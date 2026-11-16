import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/pt.json";
import type { EmployeeSummary } from "@/modules/directory/queries";
import type { HeldBadge } from "@/modules/play/badges";
import { EmployeeCard } from "./employee-card";

const EMPLOYEE: EmployeeSummary = {
  userId: "u1",
  displayName: "Luis Godinho",
  photoUrl: null,
  jobTitle: "Chefe de Manutenção Civil",
  email: "luis.godinho@example.test",
  phoneExt: "214",
  mobilePhone: null,
  employeeNo: "1288",
  department: { id: "d1", name: "Manutenção Civil", slug: "manutencao-civil" },
  location: null,
};

const badge = (id: string, name: string): HeldBadge => ({
  id,
  name,
  icon: "trophy",
  holders: 1,
  awardedAt: new Date(Date.UTC(2026, 10, 1)),
});

function render(badges: readonly HeldBadge[] = []): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <ul>
        <EmployeeCard employee={EMPLOYEE} badges={badges} />
      </ul>
    </NextIntlClientProvider>,
  );
}

describe("EmployeeCard", () => {
  it("shows the person's trophies by name", () => {
    const html = render([badge("b1", "Inovador"), badge("b2", "Maratonista")]);
    expect(html).toContain('aria-label="Troféus do CdM Play"');
    expect(html).toContain("Inovador");
    expect(html).toContain("Maratonista");
  });

  it("shows no trophy list for someone without trophies", () => {
    expect(render()).not.toContain("Troféus do CdM Play");
  });

  it("lists the contact details that are filled in", () => {
    const html = render();
    expect(html).toContain("Ext. 214");
    expect(html).toContain("N.º 1288");
    expect(html).not.toContain("tel:");
  });
});
