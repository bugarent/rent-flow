import { requireAdmin } from "@/lib/auth/guards";
import { TourBookingsPanel } from "@/components/admin/tour-bookings-panel";
import { listTourBookings } from "@/lib/server/tour-listings-store";

export const dynamic = "force-dynamic";

export default async function AdminTourBookingsPage() {
  await requireAdmin();
  let bookings: Awaited<ReturnType<typeof listTourBookings>> = [];
  try {
    bookings = await listTourBookings();
  } catch {
    bookings = [];
  }
  return <TourBookingsPanel initial={bookings} />;
}
