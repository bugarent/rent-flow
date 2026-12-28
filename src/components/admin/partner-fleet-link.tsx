import Link from "next/link";
import { ADMIN_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

/** Car partner number under a tour partner number; opens that car partner. */
export function PartnerFleetLink({
  fleet,
  name,
  mobile = false,
}: {
  fleet: { id: string; code: string };
  name: string;
  mobile?: boolean;
}) {
  return (
    <Link
      href={`${ADMIN_BASE}/partners/${encodeURIComponent(fleet.id)}?returnTab=tour&tab=cars`}
      title={name}
      className={cn(
        "text-sm font-extrabold text-sky-800 hover:underline",
        mobile ? "ms-auto flex min-h-10 w-fit items-center text-end" : "block text-left",
      )}
    >
      {fleet.code}
    </Link>
  );
}
