import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getAdminSession, getPartnerSession } from "@/lib/auth/sessions";
import { prisma } from "@/lib/prisma";
import { clampPublicPhotoUrls, photoLimitsForListing } from "@/lib/brand";
import { parseCarDetails } from "@/lib/cars/car-details";
import { readTourStory } from "@/lib/tours/tour-story";

function isTourListingPayload(listingKind: unknown, description: string | null | undefined) {
  if (listingKind === "tour") return true;
  return Boolean(readTourStory(parseCarDetails(description)));
}
import {
  isMandatoryExtra,
  normalizePartnerExtraPrice,
  type PartnerExtraInput,
} from "@/lib/extras/pricing";
import { resolvePartnerDeliveryPrices } from "@/lib/delivery/pricing";
import { scopePickupPlacesInDescription } from "@/lib/cars/scope-pickup-places";
import { listPartnerScopedDeliveryLocations, persistableCarDeliveryRows } from "@/lib/server/delivery-locations";
import { withPartnerDeliveryPrices } from "@/lib/server/partner-delivery-listing-sync";
import { cabinetExtrasForCar } from "@/lib/server/cabinet-extras-for-car";
import { readCarInsuranceDoc, readCarInsuranceUrl } from "@/lib/server/car-insurance-store";
import { ensureExtrasExistInDb, extrasRowsForCarFk, listExtraServices } from "@/lib/server/extras-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { sessionOwnsPartnerId } from "@/lib/server/active-partner";
import {
  deleteFileCar,
  fileCarToApiShape,
  getFileCar,
  isFileCarOwner,
  updateFileCar,
} from "@/lib/server/partner-cars-store";
import {
  isValidRegistrationNumber,
  normalizeRegistrationNumber,
} from "@/lib/cars/registration-number";
import { extrasModerationChange } from "@/lib/cars/car-details";
import { explainListingUpdateError } from "@/lib/cars/listing-update-error";
import { hiddenReasonAfterPartnerEdit, isPubliclyVisibleListing } from "@/lib/cars/listing-visibility";
import { clearPublishedCarSnapshot } from "@/lib/server/car-published-store";
import {
  normalizePartnerCategorySlug,
  resolveCategorySlugForCar,
} from "@/lib/server/category-mapping";
import {
  clearPublicCarCache,
  enrichPublicCarPayload,
  loadPublicCarPayload,
  PUBLIC_CAR_INCLUDE,
  shapeFileCarForApi,
} from "@/lib/server/public-car-payload";
import { revalidatePublishedListing } from "@/lib/server/revalidate-public-content";

async function withCabinetExtras<T extends object>(payload: T, partnerId: string | null | undefined, carId: string) {
  const id = String(partnerId || "").trim();
  if (!id) return payload;
  try {
    const cabinetExtras = await cabinetExtrasForCar(id, carId);
    return { ...payload, cabinetExtras };
  } catch (error) {
    console.warn("[cars] cabinet extras", error);
    return payload;
  }
}

async function resolveCarExtras(rawExtras: unknown, partnerId?: string | null) {
  const catalog = await listExtraServices({ activeOnly: true });
  await ensureExtrasExistInDb(catalog);
  const inputs = Array.isArray(rawExtras) ? (rawExtras as PartnerExtraInput[]) : [];
  const inputById = new Map(inputs.map((i) => [i.extraServiceId, i]));
  const { isCoreTplSlug } = await import("@/lib/extras/tpl-partner-choice");
  const { partnerCoreTplIsOff } = await import("@/lib/server/extras/tpl-off");
  const tplOff = await partnerCoreTplIsOff(partnerId);

  const rows: Array<{ extraServiceId: string; priceEur: number; forbidden?: boolean }> = [];
  for (const service of catalog) {
    if (tplOff && isCoreTplSlug(service.slug)) continue;
    const input = inputById.get(service.id);
    // The car form sends every service the partner activated in the cabinet.
    // Omitted or explicitly off services stay off the listing. Mandatory ones stay on.
    if (!input && !isMandatoryExtra(service)) continue;
    // Core TPL with cabinet Off: do not force-attach when the form omitted it.
    if (!input && isCoreTplSlug(service.slug)) continue;
    const normalized = normalizePartnerExtraPrice(
      service,
      input ?? {
        extraServiceId: service.id,
        enabled: true,
        priceEur: service.defaultPriceEur,
      },
    );
    if (normalized) rows.push(normalized);
  }
  return extrasRowsForCarFk(rows, catalog);
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [partnerSession, adminSession] = await Promise.all([getPartnerSession(), getAdminSession()]);
  const isAdmin = adminSession?.user.role === "ADMIN";
  const isVendor = partnerSession?.user.role === "VENDOR";
  const url = new URL(req.url);
  // Keep the times: period discounts are spread over the same charged days as the price.
  const rangeFrom = String(url.searchParams.get("startDate") || "").trim().slice(0, 32);
  const rangeTo = String(url.searchParams.get("endDate") || rangeFrom).trim().slice(0, 32);

  if (!partnerSession && !adminSession) {
    const publicCar = await loadPublicCarPayload(id, { rangeFrom, rangeTo });
    if (!publicCar) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(publicCar);
  }

  async function withPublishedSnapshotForAdmin<T extends object>(
    payload: T,
  ): Promise<T & { publishedSnapshot?: unknown; fieldChanges?: unknown }> {
    if (!isAdmin) return payload;
    try {
      const { readPublishedCarSnapshot, readCarFieldChanges } = await import(
        "@/lib/server/car-published-store"
      );
      const carKey = String(("id" in payload && payload.id) || id);
      const [snapshot, fieldChanges] = await Promise.all([
        readPublishedCarSnapshot(carKey),
        readCarFieldChanges(carKey),
      ]);
      return {
        ...payload,
        ...(snapshot ? { publishedSnapshot: snapshot } : {}),
        ...(fieldChanges && Object.keys(fieldChanges).length ? { fieldChanges } : {}),
      };
    } catch {
      return payload;
    }
  }

  async function enrichPublicCar<T extends object>(
    payload: T,
    partnerIdHint?: string,
    keepStoredExtras?: boolean,
  ) {
    return enrichPublicCarPayload(payload, {
      carId: id,
      partnerIdHint,
      rangeFrom,
      rangeTo,
      // The edit form reads stored rows. The checkout overlay adds and removes
      // services as cabinet prefs load, so the same listing flickered.
      keepStoredExtras,
    });
  }

  let car: Prisma.CarGetPayload<{ include: typeof PUBLIC_CAR_INCLUDE & { passport: true } }> | null = null;
  try {
    car = await prisma.car.findUnique({
      where: { id },
      include: {
        ...PUBLIC_CAR_INCLUDE,
        ...(isAdmin || isVendor ? { passport: true } : {}),
      },
    });
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  if (!car) {
    const fileCar = await getFileCar(id);
    if (!fileCar) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const isOwner = isFileCarOwner(fileCar, partnerSession?.user);
    const publicOk = isPubliclyVisibleListing(fileCar);
    if (!publicOk && !isAdmin && !isOwner) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const insuranceDoc = await readCarInsuranceDoc(id);
    const shaped = await shapeFileCarForApi(
      fileCar,
      insuranceDoc?.insuranceUrl || null,
      insuranceDoc?.insuranceExpiresAt || null,
    );
    // Partner edit does not need checkout enrichment (delivery catalog, payments,
    // languages). That work is what made the window sit on "loading" and, when it
    // failed, hid the photos and documents until a later reload.
    if ((isAdmin || isOwner) && !rangeFrom) {
      return NextResponse.json(
        await withPublishedSnapshotForAdmin(
          await withCabinetExtras(shaped, fileCar.partnerId, id),
        ),
      );
    }
    const payload = await enrichPublicCar(shaped, fileCar.partnerId, isAdmin || isOwner);
    if (!isAdmin && !isOwner) {
      const { passport: _passport, insuranceUrl: _insurance, ...publicPayload } = payload;
      return NextResponse.json(publicPayload);
    }
    return NextResponse.json(await withPublishedSnapshotForAdmin(payload));
  }

  const isOwner = Boolean(
    partnerSession?.user &&
      (car.partner?.userId === partnerSession.user.id ||
        (car.partnerId &&
          (await sessionOwnsPartnerId(
            car.partnerId,
            partnerSession.user.id,
            partnerSession.user.email,
          )))),
  );
  const publicOk = isPubliclyVisibleListing(car);
  if (!publicOk && !isAdmin && !isOwner) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isAdmin && !isOwner) {
    const { passport: _passport, ...publicCar } = car as typeof car & { passport?: unknown };
    return NextResponse.json(await enrichPublicCar(publicCar, car.partner?.id));
  }
  const insuranceDoc = await readCarInsuranceDoc(id);
  const insuranceUrl = insuranceDoc?.insuranceUrl || null;
  const insuranceExpiresAt = insuranceDoc?.insuranceExpiresAt || null;
  const rejection = await (async () => {
    try {
      const { readCarRejectionNotice } = await import("@/lib/server/car-rejection-store");
      return await readCarRejectionNotice(id);
    } catch {
      return null;
    }
  })();
  if ((isAdmin || isOwner) && !rangeFrom) {
    const passport =
      car && "passport" in car && car.passport
        ? {
            ...car.passport,
            insuranceUrl: insuranceUrl || null,
            insuranceExpiresAt: insuranceExpiresAt || null,
          }
        : undefined;
    return NextResponse.json(
      await withPublishedSnapshotForAdmin(
        await withCabinetExtras(
          {
            ...car,
            ...(passport ? { passport } : {}),
            insuranceUrl: insuranceUrl || null,
            insuranceExpiresAt: insuranceExpiresAt || null,
            rejectionNotice: rejection,
          },
          car.partnerId,
          id,
        ),
      ),
    );
  }
  if (car && "passport" in car && car.passport) {
    return NextResponse.json(
      await withPublishedSnapshotForAdmin(
        await enrichPublicCar(
          {
            ...car,
            passport: {
              ...car.passport,
              insuranceUrl: insuranceUrl || null,
              insuranceExpiresAt: insuranceExpiresAt || null,
            },
            insuranceUrl: insuranceUrl || null,
            insuranceExpiresAt: insuranceExpiresAt || null,
            rejectionNotice: rejection,
          },
          car.partner?.id,
          true,
        ),
      ),
    );
  }
  return NextResponse.json(
    await withPublishedSnapshotForAdmin(
      await enrichPublicCar(
        {
          ...car,
          insuranceUrl: insuranceUrl || null,
          insuranceExpiresAt: insuranceExpiresAt || null,
          rejectionNotice: rejection,
        },
        car.partner?.id,
        true,
      ),
    ),
  );
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const partnerSession = await getPartnerSession();
  const adminSession = await getAdminSession();
  if (!partnerSession && !adminSession) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  clearPublicCarCache(id);
  let car: Prisma.CarGetPayload<{
    include: { partner: true; photos: true; passport: true; extras: { include: { extraService: true } } };
  }> | null = null;
  try {
    car = await prisma.car.findUnique({
      where: { id },
      include: { partner: true, photos: true, passport: true, extras: { include: { extraService: true } } },
    });
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  if (!car) {
    const fileCar = await getFileCar(id);
    if (!fileCar) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const fileOwner = isFileCarOwner(fileCar, partnerSession?.user);
    const fileAdmin = adminSession?.user.role === "ADMIN";
    if (!fileOwner && !fileAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const fileBody = await req.json();
    const fileTour = isTourListingPayload(fileBody.listingKind, fileCar.description || "");
    const filePhotoLimits = photoLimitsForListing(fileTour ? "tour" : "fleet");
    const filePhotosRaw = fileBody.photos ?? fileBody.images;
    const photos: string[] | undefined = Array.isArray(filePhotosRaw)
      ? clampPublicPhotoUrls(filePhotosRaw, filePhotoLimits.max)
      : undefined;
    if (fileOwner && photos && photos.length < filePhotoLimits.min) {
      return NextResponse.json(
        { error: `At least ${filePhotoLimits.min} public photos are required` },
        { status: 400 },
      );
    }
    const nextRegistration =
      fileBody.registrationNumber != null
        ? normalizeRegistrationNumber(String(fileBody.registrationNumber))
        : fileCar.registrationNumber;
    if (nextRegistration && !isValidRegistrationNumber(nextRegistration)) {
      return NextResponse.json({ error: "Invalid registration number" }, { status: 400 });
    }
    if (nextRegistration) {
      const { assertRegistrationAvailable, plateTakenResponse } = await import(
        "@/lib/server/assert-registration-available"
      );
      const check = await assertRegistrationAvailable(nextRegistration, { excludeId: id });
      if (!check.ok) {
        return NextResponse.json(plateTakenResponse(), { status: 409 });
      }
    }
    const { nextListingStatusAfterPartnerEdit } = await import("@/lib/server/car-published-store");
    const { liveInputFromCarFields, recordPartnerListingEditDiff } = await import(
      "@/lib/server/car-listing-edit-diff"
    );
    const adminCorrection = Boolean(fileAdmin && fileBody.adminEdit === true);
    const adminPublish = Boolean(adminCorrection && fileBody.publish === true);
    const nextStatus = adminPublish
      ? "APPROVED"
      : adminCorrection
        ? fileCar.status
        : fileAdmin && fileBody.status
          ? String(fileBody.status)
          : fileOwner
            ? nextListingStatusAfterPartnerEdit(fileCar.status)
            : fileCar.status;
    const insuranceBefore = await readCarInsuranceUrl(id);
    const beforeLive =
      fileOwner && !adminCorrection
        ? liveInputFromCarFields({
          title: fileCar.title,
          description: fileCar.description,
          dailyRateEur: fileCar.dailyRateEur,
          discountPercent: (fileCar as { discountPercent?: number }).discountPercent || 0,
          make: fileCar.make,
          model: fileCar.model,
          year: fileCar.year,
          registrationNumber: fileCar.registrationNumber || "",
          seats: fileCar.seats,
          doors: fileCar.doors,
          fuelType: fileCar.fuelType,
          transmission: fileCar.transmission,
          photoUrls: Array.isArray(fileCar.photos) ? fileCar.photos.map(String) : [],
          passportFrontUrl: fileCar.passportFrontUrl || "",
          passportBackUrl: fileCar.passportBackUrl || "",
          insuranceUrl: insuranceBefore || "",
        })
      : null;
    const nextMake = fileBody.make != null ? String(fileBody.make) : fileCar.make;
    const nextModel = fileBody.model != null ? String(fileBody.model) : fileCar.model;
    let nextCategorySlug = fileCar.categorySlug;
    if (Object.prototype.hasOwnProperty.call(fileBody, "categorySlug")) {
      const rawSlug = String(fileBody.categorySlug ?? "").trim();
      try {
        nextCategorySlug =
          (await normalizePartnerCategorySlug(rawSlug)) ||
          (await resolveCategorySlugForCar(nextMake, nextModel)) ||
          rawSlug ||
          null;
      } catch {
        nextCategorySlug = rawSlug || fileCar.categorySlug;
      }
    } else if (fileBody.make != null || fileBody.model != null) {
      try {
        nextCategorySlug =
          (await resolveCategorySlugForCar(nextMake, nextModel)) || fileCar.categorySlug;
      } catch {
        nextCategorySlug = fileCar.categorySlug;
      }
    }
    let nextDescription = fileBody.description ?? fileCar.description;
    if (typeof fileBody.description === "string") {
      const { alignPublicListingDescription } = await import("@/lib/server/align-listing-tariffs");
      const alignedDescription = await alignPublicListingDescription(fileBody.description, fileCar.partnerId);
      if (typeof alignedDescription === "string") nextDescription = alignedDescription;
    }
    const updated = await updateFileCar(id, {
      title: fileBody.title ?? fileCar.title,
      description: nextDescription,
      dailyRateEur: fileBody.dailyRateEur != null ? Number(fileBody.dailyRateEur) : fileCar.dailyRateEur,
      make: nextMake,
      model: nextModel,
      year: fileBody.year != null ? Number(fileBody.year) : fileCar.year,
      seats: fileBody.seats != null ? Number(fileBody.seats) : fileCar.seats,
      doors: fileBody.doors != null ? Number(fileBody.doors) : fileCar.doors,
      transmission: fileBody.transmission != null ? String(fileBody.transmission) : fileCar.transmission,
      fuelType: fileBody.fuelType != null ? String(fileBody.fuelType) : fileCar.fuelType,
      registrationNumber: nextRegistration || null,
      categorySlug: nextCategorySlug,
      status: nextStatus as typeof fileCar.status,
      hiddenReason: adminPublish
        ? null
        : nextStatus === "APPROVED"
          ? null
          : fileAdmin && fileBody.hiddenReason !== undefined
            ? fileBody.hiddenReason
            : fileOwner
              ? hiddenReasonAfterPartnerEdit({
                  prevStatus: fileCar.status,
                  prevReason: fileCar.hiddenReason,
                  nextStatus,
                })
              : fileCar.hiddenReason,
      photos: Array.isArray(photos) ? photos : fileCar.photos,
      passportFrontUrl: fileBody.passportFrontUrl ?? fileCar.passportFrontUrl,
      passportBackUrl: fileBody.passportBackUrl ?? fileCar.passportBackUrl,
      extras: (() => {
        if (!Array.isArray(fileBody.extras)) return fileCar.extras;
        if (adminCorrection && fileBody.extras.length === 0) return fileCar.extras;
        const mapped = fileBody.extras
          .filter(
            (e: { enabled?: boolean; forbidden?: boolean }) =>
              e.forbidden === true || e.enabled !== false,
          )
          .map((e: { extraServiceId: string; priceEur?: number | null; forbidden?: boolean }) => ({
            extraServiceId: e.extraServiceId,
            priceEur: e.forbidden ? 0 : Number(e.priceEur ?? 0),
            ...(e.forbidden ? { forbidden: true as const } : {}),
          }));
        if (!adminCorrection) return mapped;
        const inputIds = new Set(
          fileBody.extras
            .map((e: { extraServiceId?: string }) => String(e.extraServiceId || ""))
            .filter(Boolean),
        );
        const kept = (fileCar.extras || []).filter(
          (e) => e.extraServiceId && !inputIds.has(e.extraServiceId),
        );
        return [...mapped, ...kept];
      })(),
      deliveryPrices: Array.isArray(fileBody.deliveryPrices)
        ? fileBody.deliveryPrices
            .filter((d: { enabled?: boolean }) => d.enabled !== false)
            .map(
              (d: {
                deliveryLocationId: string;
                priceEur?: number | null;
                freeAfterDays?: number;
                travelTimeMinutes?: number;
              }) => ({
                deliveryLocationId: d.deliveryLocationId,
                priceEur: Number(d.priceEur ?? 0),
                freeAfterDays: Number(d.freeAfterDays ?? 0),
                travelTimeMinutes: Number(d.travelTimeMinutes ?? 0),
              }),
            )
        : fileCar.deliveryPrices,
    });
    const insuranceDoc = await readCarInsuranceDoc(id);
    const insuranceUrl = insuranceDoc?.insuranceUrl || null;
    const insuranceExpiresAt = insuranceDoc?.insuranceExpiresAt || null;
    const saved = updated ?? fileCar;
    if (beforeLive) {
      try {
        const nextPhotos = Array.isArray(photos) ? photos.map(String) : saved.photos || [];
        await recordPartnerListingEditDiff({
          carId: id,
          previousStatus: fileCar.status,
          before: beforeLive,
          afterLive: liveInputFromCarFields({
            title: saved.title,
            description: saved.description,
            dailyRateEur: saved.dailyRateEur,
            discountPercent: (saved as { discountPercent?: number }).discountPercent || 0,
            make: saved.make,
            model: saved.model,
            year: saved.year,
            registrationNumber: saved.registrationNumber || "",
            seats: saved.seats,
            doors: saved.doors,
            fuelType: saved.fuelType,
            transmission: saved.transmission,
            photoUrls: nextPhotos,
            passportFrontUrl: saved.passportFrontUrl || "",
            passportBackUrl: saved.passportBackUrl || "",
            insuranceUrl: insuranceUrl || "",
          }),
          extrasChange: extrasModerationChange(
            fileCar.description,
            Array.isArray(fileCar.extras) ? fileCar.extras : [],
            saved.description,
          ),
        });
      } catch (error) {
        console.error("[cars PATCH file] recordPartnerListingEditDiff", error);
      }
    }
    if (adminPublish || (adminCorrection && nextStatus === "APPROVED")) {
      await clearPublishedCarSnapshot(id);
      clearPublicCarCache(id);
      revalidatePublishedListing(id);
    }
    if (nextStatus === "PENDING" || nextStatus === "PENDING_REMODERATION") {
      const { invalidateAdminModerationUnread } = await import(
        "@/lib/server/admin-moderation-unread"
      );
      invalidateAdminModerationUnread();
    }
    return NextResponse.json({
      ...fileCarToApiShape(saved, insuranceUrl, insuranceExpiresAt),
      deliveryAdjustments: [],
    });
  }

  const isOwner = Boolean(
    partnerSession &&
      (car.partner?.userId === partnerSession.user.id ||
        (car.partnerId &&
          (await sessionOwnsPartnerId(
            car.partnerId,
            partnerSession.user.id,
            partnerSession.user.email,
          )))),
  );
  const isAdmin = adminSession?.user.role === "ADMIN";
  if (!isOwner && !isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();

  // Partner "Update" always saves the listing and sends it to re-moderation.
  // An admin cookie in the same browser must not skip that write.
  // adminEdit saves the same fields and keeps the current moderation status.
  const adminCorrection = Boolean(isAdmin && body.adminEdit === true);
  const adminPublish = Boolean(adminCorrection && body.publish === true);
  if (isOwner || adminCorrection) {
    const tourListing = isTourListingPayload(body.listingKind, car.description || "");
    const photoLimits = photoLimitsForListing(tourListing ? "tour" : "fleet");
    const photosRaw = body.photos ?? body.images;
    const photos: string[] | undefined = Array.isArray(photosRaw)
      ? clampPublicPhotoUrls(photosRaw, photoLimits.max)
      : undefined;
    if (photos && photos.length < photoLimits.min) {
      return NextResponse.json(
        { error: `At least ${photoLimits.min} public photos are required` },
        { status: 400 },
      );
    }

    const nextRegistrationCheck =
      body.registrationNumber != null
        ? normalizeRegistrationNumber(String(body.registrationNumber))
        : normalizeRegistrationNumber(String(car.registrationNumber || ""));
    if (nextRegistrationCheck) {
      if (!isValidRegistrationNumber(nextRegistrationCheck)) {
        return NextResponse.json({ error: "Invalid registration number" }, { status: 400 });
      }
      const { assertRegistrationAvailable, plateTakenResponse } = await import(
        "@/lib/server/assert-registration-available"
      );
      const check = await assertRegistrationAvailable(nextRegistrationCheck, { excludeId: id });
      if (!check.ok) {
        return NextResponse.json(plateTakenResponse(), { status: 409 });
      }
    }

    try {
      const { nextListingStatusAfterPartnerEdit } = await import("@/lib/server/car-published-store");
      const { liveInputFromCarFields, recordPartnerListingEditDiff } = await import(
        "@/lib/server/car-listing-edit-diff"
      );
      const nextStatus = adminPublish
        ? "APPROVED"
        : adminCorrection
          ? String(car.status)
          : nextListingStatusAfterPartnerEdit(String(car.status));
      const insuranceBefore = await readCarInsuranceUrl(id);
      const existingPhotos = Array.isArray(car.photos)
        ? car.photos
            .map((p: { url?: string } | string) => (typeof p === "string" ? p : String(p?.url || "")))
            .filter(Boolean)
        : [];
      const beforeLive = liveInputFromCarFields({
        title: car.title,
        description: car.description,
        dailyRateEur: car.dailyRateEur,
        discountPercent: car.discountPercent,
        make: car.make,
        model: car.model,
        year: car.year,
        registrationNumber: car.registrationNumber,
        seats: car.seats,
        doors: car.doors,
        fuelType: car.fuelType,
        transmission: car.transmission,
        photoUrls: existingPhotos,
        passportFrontUrl: car.passport?.frontUrl || "",
        passportBackUrl: car.passport?.backUrl || "",
        insuranceUrl: insuranceBefore || "",
      });
      let extraRows =
        body.extras !== undefined ? await resolveCarExtras(body.extras, car.partnerId) : null;
      if (adminCorrection && extraRows && Array.isArray(body.extras) && body.extras.length === 0) {
        extraRows = null;
      } else if (adminCorrection && extraRows && Array.isArray(car.extras)) {
        const inputIds = new Set(
          (Array.isArray(body.extras) ? body.extras : [])
            .map((row: { extraServiceId?: string }) => String(row?.extraServiceId || ""))
            .filter(Boolean),
        );
        for (const existing of car.extras) {
          const extraServiceId = String(existing.extraServiceId || "");
          if (!extraServiceId || inputIds.has(extraServiceId)) continue;
          if (extraRows.some((row) => row.extraServiceId === extraServiceId)) continue;
          extraRows.push({ extraServiceId, priceEur: Number(existing.priceEur) || 0 });
        }
      }
      let deliveryRows: ReturnType<typeof resolvePartnerDeliveryPrices>["rows"] | null = null;
      let deliveryAdjustments: ReturnType<typeof resolvePartnerDeliveryPrices>["adjustments"] = [];
      if (body.deliveryPrices !== undefined) {
        const deliveryCatalog = await listPartnerScopedDeliveryLocations(car.partnerId);
        if (typeof body.description === "string") {
          body.description = scopePickupPlacesInDescription(body.description, deliveryCatalog);
        }
        if (!deliveryCatalog.length) {
          if (!adminCorrection) {
            return NextResponse.json(
              { error: "No operating airports on your partner profile. Contact admin before listing." },
              { status: 400 },
            );
          }
        } else {
          const resolved = resolvePartnerDeliveryPrices(deliveryCatalog, body.deliveryPrices);
          deliveryAdjustments = resolved.adjustments;
          if (!resolved.rows.length) {
            if (!adminCorrection) {
              return NextResponse.json(
                {
                  error: "Enable Delivery for at least one of your operating airports.",
                  code: "NO_DELIVERY",
                },
                { status: 400 },
              );
            }
          } else {
            const pricedRows = await withPartnerDeliveryPrices(car.partnerId, resolved.rows, deliveryCatalog);
            const persistable = await persistableCarDeliveryRows(pricedRows, deliveryCatalog);
            // null = database check failed; leave the car's existing delivery rows in place.
            // An empty list means every selected place is file-only (cities). Those stay in
            // the listing description and must not abort the rest of the update.
            deliveryRows = persistable;
          }
        }
      }

      if (body.year != null && !Number.isInteger(Number(body.year))) {
        return NextResponse.json(
          { error: "Year is not a valid number, so the listing was not saved.", code: "INVALID_FIELD" },
          { status: 400 },
        );
      }
      if (body.transmission != null && !["AUTOMATIC", "MANUAL"].includes(String(body.transmission))) {
        return NextResponse.json(
          { error: "Transmission is not a valid value, so the listing was not saved.", code: "INVALID_FIELD" },
          { status: 400 },
        );
      }
      if (
        body.fuelType != null &&
        !["PETROL", "DIESEL", "HYBRID", "ELECTRIC", "LPG"].includes(String(body.fuelType))
      ) {
        return NextResponse.json(
          { error: "Fuel type is not a valid value, so the listing was not saved.", code: "INVALID_FIELD" },
          { status: 400 },
        );
      }
      if (body.dailyRateEur != null && !Number.isFinite(Number(body.dailyRateEur))) {
        return NextResponse.json(
          { error: "Daily price is not a valid number, so the listing was not saved.", code: "INVALID_FIELD" },
          { status: 400 },
        );
      }

      const nextMake = body.make != null ? String(body.make) : car.make;
      const nextModel = body.model != null ? String(body.model) : car.model;
      let nextCategorySlug: string | null | undefined = undefined;
      if (Object.prototype.hasOwnProperty.call(body, "categorySlug")) {
        const rawSlug = String(body.categorySlug ?? "").trim();
        try {
          nextCategorySlug =
            (await normalizePartnerCategorySlug(rawSlug)) ||
            (await resolveCategorySlugForCar(nextMake, nextModel)) ||
            rawSlug ||
            null;
        } catch {
          nextCategorySlug = rawSlug || car.categorySlug;
        }
      } else if (body.make != null || body.model != null) {
        try {
          nextCategorySlug =
            (await resolveCategorySlugForCar(nextMake, nextModel)) || car.categorySlug;
        } catch {
          nextCategorySlug = car.categorySlug;
        }
      }

      if (typeof body.description === "string") {
        const { alignPublicListingDescription } = await import("@/lib/server/align-listing-tariffs");
        const alignedDescription = await alignPublicListingDescription(body.description, car.partnerId);
        if (typeof alignedDescription === "string") body.description = alignedDescription;
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (photos) {
          await tx.carPhoto.deleteMany({ where: { carId: id } });
          await tx.carPhoto.createMany({
            data: photos.map((url, sortOrder) => ({ carId: id, url, sortOrder })),
          });
        }
        if (body.passportFrontUrl && body.passportBackUrl) {
          await tx.carPassport.upsert({
            where: { carId: id },
            create: { carId: id, frontUrl: body.passportFrontUrl, backUrl: body.passportBackUrl },
            update: { frontUrl: body.passportFrontUrl, backUrl: body.passportBackUrl },
          });
        }
        if (extraRows) {
          await tx.carExtra.deleteMany({ where: { carId: id } });
          if (extraRows.length) {
            await tx.carExtra.createMany({
              data: extraRows.map((row) => ({
                carId: id,
                extraServiceId: row.extraServiceId,
                priceEur: row.priceEur,
              })),
            });
          }
        }
        if (deliveryRows) {
          await tx.carDeliveryPrice.deleteMany({ where: { carId: id } });
          if (deliveryRows.length) {
            await tx.carDeliveryPrice.createMany({
              data: deliveryRows.map((row) => ({
                carId: id,
                deliveryLocationId: row.deliveryLocationId,
                priceEur: row.priceEur,
                freeAfterDays: row.freeAfterDays,
                travelTimeMinutes: row.travelTimeMinutes,
              })),
            });
          }
        }

        return tx.car.update({
          where: { id },
          data: {
            make: body.make != null ? String(body.make) : undefined,
            model: body.model != null ? String(body.model) : undefined,
            year: body.year != null ? Number(body.year) : undefined,
            seats: body.seats != null ? Number(body.seats) : undefined,
            doors: body.doors != null ? Number(body.doors) : undefined,
            transmission: body.transmission ?? undefined,
            fuelType: body.fuelType ?? undefined,
            registrationNumber:
              body.registrationNumber != null
                ? normalizeRegistrationNumber(String(body.registrationNumber)) || null
                : undefined,
            title: body.title ?? undefined,
            description: body.description ?? undefined,
            dailyRateEur: body.dailyRateEur != null ? Number(body.dailyRateEur) : undefined,
            discountPercent: body.discountPercent != null ? Number(body.discountPercent) : undefined,
            ...(nextCategorySlug !== undefined ? { categorySlug: nextCategorySlug } : {}),
            status: nextStatus as
              | "PENDING"
              | "PENDING_REMODERATION"
              | "DRAFT"
              | "APPROVED"
              | "REJECTED"
              | "HIDDEN",
            hiddenReason: adminPublish
              ? null
              : hiddenReasonAfterPartnerEdit({
                  prevStatus: String(car.status),
                  prevReason: car.hiddenReason,
                  nextStatus,
                }),
          },
          include: {
            photos: true,
            extras: { include: { extraService: true } },
            deliveryPrices: true,
          },
        });
      });
      if (!adminCorrection) {
      try {
        const insuranceDoc = await readCarInsuranceDoc(id);
        const insuranceUrl = insuranceDoc?.insuranceUrl || null;
        const nextPhotos = Array.isArray(photos)
          ? photos.map(String)
          : Array.isArray(updated.photos)
            ? updated.photos
                .map((p: { url?: string } | string) =>
                  typeof p === "string" ? p : String(p?.url || ""),
                )
                .filter(Boolean)
            : [];
        await recordPartnerListingEditDiff({
          carId: id,
          previousStatus: String(car.status),
          before: beforeLive,
          afterLive: liveInputFromCarFields({
            title: updated.title,
            description: updated.description,
            dailyRateEur: updated.dailyRateEur,
            discountPercent: updated.discountPercent,
            make: updated.make,
            model: updated.model,
            year: updated.year,
            registrationNumber: updated.registrationNumber,
            seats: updated.seats,
            doors: updated.doors,
            fuelType: updated.fuelType,
            transmission: updated.transmission,
            photoUrls: nextPhotos,
            passportFrontUrl:
              body.passportFrontUrl != null
                ? String(body.passportFrontUrl)
                : car.passport?.frontUrl || "",
            passportBackUrl:
              body.passportBackUrl != null
                ? String(body.passportBackUrl)
                : car.passport?.backUrl || "",
            insuranceUrl: insuranceUrl || "",
          }),
          extrasChange: extrasModerationChange(
            String(car.description || ""),
            Array.isArray(car.extras) ? car.extras : [],
            String(updated.description || ""),
          ),
        });
      } catch (error) {
        console.error("[cars PATCH] recordPartnerListingEditDiff", error);
      }
      }
      const insuranceAfter = await readCarInsuranceDoc(id);
      if (adminPublish || (adminCorrection && nextStatus === "APPROVED")) {
        await clearPublishedCarSnapshot(id);
        clearPublicCarCache(id);
        revalidatePublishedListing(id);
      }
      if (nextStatus === "PENDING" || nextStatus === "PENDING_REMODERATION") {
        const { invalidateAdminModerationUnread } = await import(
          "@/lib/server/admin-moderation-unread"
        );
        invalidateAdminModerationUnread();
      }
      const updateNotice = adminPublish
        ? "PUBLISHED"
        : adminCorrection
          ? "SAVED"
          : nextStatus === "PENDING_REMODERATION"
          ? "REMODERATION"
          : nextStatus === "PENDING"
            ? "PENDING"
            : "SAVED";
      return NextResponse.json({
        ...updated,
        deliveryAdjustments,
        insuranceUrl: insuranceAfter?.insuranceUrl || null,
        insuranceExpiresAt: insuranceAfter?.insuranceExpiresAt || null,
        updateNotice,
      });
    } catch (error) {
      console.error("[cars PATCH owner]", error);
      const explained = explainListingUpdateError(error);
      return NextResponse.json(
        { error: explained.message, code: explained.code },
        { status: explained.status },
      );
    }
  }

  const statusUpdated = await prisma.car.update({
    where: { id },
    data: {
      status: body.status ?? undefined,
      hiddenReason: body.status === "APPROVED" ? null : body.hiddenReason,
    },
  });
  revalidatePublishedListing(id);
  return NextResponse.json(statusUpdated);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const partnerSession = await getPartnerSession();
  const adminSession = await getAdminSession();
  const isAdmin = adminSession?.user.role === "ADMIN";
  if (!partnerSession && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  clearPublicCarCache(id);

  let car: { partner?: { userId?: string | null } | null; partnerId?: string } | null = null;
  try {
    car = await prisma.car.findUnique({
      where: { id },
      include: { partner: { select: { userId: true } } },
    });
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  if (car) {
    const isOwner = Boolean(
      partnerSession &&
        (car.partner?.userId === partnerSession.user.id ||
          (car.partnerId &&
            (await sessionOwnsPartnerId(
              car.partnerId,
              partnerSession.user.id,
              partnerSession.user.email,
            )))),
    );
    if (!isOwner && !isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    try {
      await prisma.car.delete({ where: { id } });
    } catch (error) {
      if (!isDbOfflineError(error)) {
        console.error("[cars DELETE]", error);
        return NextResponse.json({ error: "Failed to delete listing" }, { status: 500 });
      }
    }
    await deleteFileCar(id);
    try {
      const { clearCarRejectionNotice } = await import("@/lib/server/car-rejection-store");
      await clearCarRejectionNotice(id);
    } catch {
      /* optional */
    }
    revalidatePublishedListing(id);
    return NextResponse.json({ ok: true });
  }

  const fileCar = await getFileCar(id);
  if (!fileCar) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const fileOwner = isFileCarOwner(fileCar, partnerSession?.user);
  if (!fileOwner && !isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const fileDeleted = await deleteFileCar(id);
  if (!fileDeleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const { clearCarRejectionNotice } = await import("@/lib/server/car-rejection-store");
    await clearCarRejectionNotice(id);
  } catch {
    /* optional */
  }
  revalidatePublishedListing(id);
  return NextResponse.json({ ok: true });
}
