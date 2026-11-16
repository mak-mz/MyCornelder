import { Building2, Hash, Mail, MapPin, Phone, Smartphone } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PlayIcon } from "@/components/play/play-icon";
import { Avatar } from "@/components/ui/avatar";
import type { EmployeeSummary } from "@/modules/directory/queries";
import type { HeldBadge } from "@/modules/play/badges";

interface EmployeeCardProps {
  employee: EmployeeSummary;
  /** The person's most notable CdM Play trophies (rarest first). */
  badges?: readonly HeldBadge[];
}

/** The trophies under the name: icon and name, rarest first. */
function Trophies({ badges }: { badges: readonly HeldBadge[] }) {
  const t = useTranslations("directory.card");
  return (
    <ul aria-label={t("trophies")} className="mt-3 flex flex-wrap justify-center gap-1.5">
      {badges.map((badge) => (
        <li
          key={badge.id}
          title={badge.name}
          className="bg-accent/10 text-foreground inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pr-2 pl-1 text-xs font-medium"
        >
          <span className="bg-accent text-accent-foreground inline-flex size-5 shrink-0 items-center justify-center rounded-full">
            <PlayIcon name={badge.icon} className="size-3" />
          </span>
          <span className="truncate">{badge.name}</span>
        </li>
      ))}
    </ul>
  );
}

/** One line of contact details, with its icon. */
function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-px">{icon}</span>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const ICON = "size-3.5 shrink-0";

/**
 * A person in the directory: a vertical card with the photo on top, then the
 * name and job title, then every contact detail the viewer may see.
 */
export function EmployeeCard({ employee, badges = [] }: EmployeeCardProps) {
  const t = useTranslations("directory.card");
  return (
    <li className="border-border bg-surface hover:border-accent/50 flex flex-col rounded-lg border p-5 shadow-xs transition-colors">
      <div className="flex flex-col items-center text-center">
        <Avatar
          name={employee.displayName}
          src={employee.photoUrl}
          className="size-20 text-2xl"
        />
        <Link
          href={`/directory/${employee.userId}`}
          className="mt-3 block max-w-full font-semibold break-words hover:underline"
        >
          {employee.displayName}
        </Link>
        {employee.jobTitle ? (
          <p className="text-muted-foreground text-sm">{employee.jobTitle}</p>
        ) : null}
        {badges.length > 0 ? <Trophies badges={badges} /> : null}
      </div>
      <dl className="text-muted-foreground border-border mt-4 space-y-1.5 border-t pt-4 text-xs">
        {employee.department ? (
          <Detail icon={<Building2 className={ICON} aria-hidden="true" />}>
            {employee.department.name}
          </Detail>
        ) : null}
        {employee.location ? (
          <Detail icon={<MapPin className={ICON} aria-hidden="true" />}>
            {employee.location.name}
          </Detail>
        ) : null}
        <Detail icon={<Mail className={ICON} aria-hidden="true" />}>
          <a href={`mailto:${employee.email}`} className="hover:underline">
            {/* Break after the @ rather than inside the domain. */}
            {employee.email.split("@")[0]}@<wbr />
            {employee.email.split("@").slice(1).join("@")}
          </a>
        </Detail>
        {employee.phoneExt ? (
          <Detail icon={<Phone className={ICON} aria-hidden="true" />}>
            {t("extension", { ext: employee.phoneExt })}
          </Detail>
        ) : null}
        {employee.mobilePhone ? (
          <Detail icon={<Smartphone className={ICON} aria-hidden="true" />}>
            <a
              href={`tel:${employee.mobilePhone}`}
              aria-label={`${t("mobile")}: ${employee.mobilePhone}`}
              className="hover:underline"
            >
              {employee.mobilePhone}
            </a>
          </Detail>
        ) : null}
        {employee.employeeNo ? (
          <Detail icon={<Hash className={ICON} aria-hidden="true" />}>
            {t("employeeNo", { number: employee.employeeNo })}
          </Detail>
        ) : null}
      </dl>
    </li>
  );
}
