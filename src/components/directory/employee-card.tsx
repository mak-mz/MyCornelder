import { Building2, Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { EmployeeSummary } from "@/modules/directory/queries";

interface EmployeeCardProps {
  employee: EmployeeSummary;
}

export function EmployeeCard({ employee }: EmployeeCardProps) {
  return (
    <li className="border-border bg-surface hover:border-accent/50 rounded-lg border p-4 shadow-xs transition-colors">
      <div className="flex items-start gap-3">
        <Avatar name={employee.displayName} src={employee.photoUrl} size="md" />
        <div className="min-w-0 flex-1">
          <Link
            href={`/directory/${employee.userId}`}
            className="block truncate font-semibold hover:underline"
          >
            {employee.displayName}
          </Link>
          {employee.jobTitle ? (
            <p className="text-muted-foreground truncate text-sm">{employee.jobTitle}</p>
          ) : null}
        </div>
      </div>
      <dl className="text-muted-foreground mt-3 space-y-1 text-xs">
        {employee.department ? (
          <div className="flex items-center gap-2">
            <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
            <dd className="truncate">{employee.department.name}</dd>
          </div>
        ) : null}
        {employee.location ? (
          <div className="flex items-center gap-2">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <dd className="truncate">{employee.location.name}</dd>
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Mail className="size-3.5 shrink-0" aria-hidden="true" />
          <dd className="truncate">
            <a href={`mailto:${employee.email}`} className="hover:underline">
              {employee.email}
            </a>
          </dd>
        </div>
        {employee.phoneExt ? (
          <div className="flex items-center gap-2">
            <Phone className="size-3.5 shrink-0" aria-hidden="true" />
            <dd>Ext. {employee.phoneExt}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
