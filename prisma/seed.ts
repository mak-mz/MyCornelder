/**
 * Development seed. Idempotent: every write is an upsert keyed on a stable
 * slug/key/e-mail, so it can be re-run safely.
 *
 * The first administrator's credentials come from SEED_ADMIN_EMAIL and
 * SEED_ADMIN_PASSWORD (see .env.example). Employee accounts get a random
 * temporary password nobody knows: an administrator issues a new one from
 * Admin → Users when the person needs to sign in.
 */
import { resolveDatabaseUrls } from "../src/lib/database-url";
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  type DepartmentKind,
  type OrgPosition,
  PrismaClient,
} from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { generateTemporaryPassword } from "../src/lib/auth/temporary-password";
import {
  PERMISSIONS,
  ROLES,
  type RoleKey,
} from "../src/modules/authorization/permissions";

const { direct, pooled } = resolveDatabaseUrls();
const connectionString = direct ?? pooled;
if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL must be set to run the seed.");
}

const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
if (!adminEmail || !adminPassword) {
  throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

interface SeedEmployee {
  email: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  department: string;
  location: string;
  roles: RoleKey[];
  phoneExt?: string;
  managerEmail?: string;
  /** ISO dates; used by the dashboard celebrations widget. */
  birthDate?: string;
  hireDate?: string;
}

/** Sites of the Port of Beira (see migration 20261115070445_beira_port_locations). */
const LOCATIONS = [
  { slug: "edificio-administracao", name: "Edifício da Administração", city: "Beira" },
  { slug: "pousada", name: "Pousada", city: "Beira" },
  { slug: "terminal-contentores", name: "Terminal de Contentores", city: "Beira" },
  { slug: "terminal-carga-geral", name: "Terminal de Carga Geral", city: "Beira" },
  { slug: "manutencao", name: "Manutenção", city: "Beira" },
  { slug: "ttc", name: "TTC", city: "Beira" },
  { slug: "portao-08", name: "Portão 08", city: "Beira" },
];

/**
 * Departments in org chart order (Organograma, 04/11/2026). A top-level
 * department says which position it reports to; `parent` is the slug of the
 * department above and must come earlier in the list. The managing director
 * and the deputy executive director are people, set in the admin area.
 */
const DEPARTMENTS: {
  slug: string;
  name: string;
  sortOrder: number;
  kind: DepartmentKind;
  reportsTo?: OrgPosition;
  parent?: string;
  isStaff?: boolean;
}[] = [
  {
    slug: "hse",
    name: "Ambiente, Saúde e Segurança Ocupacional",
    sortOrder: 2,
    kind: "UNIT",
    reportsTo: "DEPUTY_DIRECTOR",
    isStaff: true,
  },
  {
    slug: "financas",
    name: "Direcção de Finanças e Contabilidade",
    sortOrder: 1,
    kind: "DIRECTION",
    reportsTo: "DEPUTY_DIRECTOR",
  },
  {
    slug: "comercial",
    name: "Direcção Comercial",
    sortOrder: 2,
    kind: "DIRECTION",
    reportsTo: "DEPUTY_DIRECTOR",
  },
  {
    slug: "comunicacao",
    name: "Marketing e Comunicação",
    sortOrder: 2,
    kind: "UNIT",
    parent: "comercial",
  },
  {
    slug: "recursos-humanos",
    name: "Direcção de Recursos Humanos",
    sortOrder: 3,
    kind: "DIRECTION",
    reportsTo: "DEPUTY_DIRECTOR",
  },
  {
    slug: "operacoes",
    name: "Direcção de Operações",
    sortOrder: 4,
    kind: "DIRECTION",
    reportsTo: "DEPUTY_DIRECTOR",
  },
  {
    slug: "engenharia",
    name: "Manutenção",
    sortOrder: 3,
    kind: "UNIT",
    parent: "operacoes",
  },
  {
    slug: "tecnologias",
    name: "Tecnologias de Informação e Comunicação (ICT)",
    sortOrder: 2,
    kind: "UNIT",
    reportsTo: "MANAGING_DIRECTOR",
  },
];

const EMPLOYEES: SeedEmployee[] = [
  {
    email: "ana.machava@cornelder.co.mz",
    firstName: "Ana",
    lastName: "Machava",
    jobTitle: "Directora de Recursos Humanos",
    department: "recursos-humanos",
    location: "edificio-administracao",
    roles: ["employee", "hr_team"],
    phoneExt: "2101",
    birthDate: "1982-03-02",
    hireDate: "2012-05-14",
  },
  {
    email: "carlos.nhaca@cornelder.co.mz",
    firstName: "Carlos",
    lastName: "Nhaca",
    jobTitle: "Gestor de Comunicação",
    department: "comunicacao",
    location: "edificio-administracao",
    roles: ["employee", "communications_team"],
    phoneExt: "2301",
    birthDate: "1988-07-21",
    hireDate: "2019-11-16",
  },
  {
    email: "joana.sitoe@cornelder.co.mz",
    firstName: "Joana",
    lastName: "Sitoe",
    jobTitle: "Gestora Documental",
    department: "tecnologias",
    location: "edificio-administracao",
    roles: ["employee", "document_manager"],
    phoneExt: "2402",
  },
  {
    email: "pedro.mutemba@cornelder.co.mz",
    firstName: "Pedro",
    lastName: "Mutemba",
    jobTitle: "Director de Operações",
    department: "operacoes",
    location: "edificio-administracao",
    roles: ["employee", "department_manager"],
    phoneExt: "2001",
    birthDate: "1975-09-09",
    hireDate: "2015-11-20",
  },
  {
    email: "luisa.cossa@cornelder.co.mz",
    firstName: "Luísa",
    lastName: "Cossa",
    jobTitle: "Supervisora de Terminal",
    department: "operacoes",
    location: "edificio-administracao",
    roles: ["employee"],
    phoneExt: "2015",
    managerEmail: "pedro.mutemba@cornelder.co.mz",
    birthDate: "1990-11-18",
    hireDate: "2021-02-01",
  },
  {
    email: "miguel.tembe@cornelder.co.mz",
    firstName: "Miguel",
    lastName: "Tembe",
    jobTitle: "Analista Financeiro",
    department: "financas",
    location: "edificio-administracao",
    roles: ["employee"],
    phoneExt: "3105",
  },
];

const CATEGORIES = [
  { slug: "institucional", name: "Institucional", colour: "#0B3C5D" },
  { slug: "operacoes", name: "Operações", colour: "#1D7874" },
  { slug: "recursos-humanos", name: "Recursos Humanos", colour: "#C9A227" },
  { slug: "seguranca", name: "Segurança", colour: "#B23A48" },
  { slug: "eventos", name: "Eventos", colour: "#5B6C8F" },
];

const SERVICE_CATEGORIES = [
  { slug: "rh", name: "Recursos Humanos" },
  { slug: "ti", name: "Suporte de TI" },
  { slug: "hse", name: "Saúde e Segurança" },
  { slug: "formacao", name: "Formação" },
  { slug: "operacional", name: "Sistemas Operacionais" },
];

const FEEDBACK_CATEGORIES = [
  { slug: "sugestao", name: "Sugestão" },
  { slug: "pergunta", name: "Pergunta" },
  { slug: "preocupacao", name: "Preocupação" },
  { slug: "elogio", name: "Elogio" },
];

async function seedPermissionsAndRoles(): Promise<Map<RoleKey, string>> {
  const permissionIds = new Map<string, string>();
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    const permission = await db.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
    permissionIds.set(key, permission.id);
  }

  const roleIds = new Map<RoleKey, string>();
  for (const [key, definition] of Object.entries(ROLES) as [
    RoleKey,
    (typeof ROLES)[RoleKey],
  ][]) {
    const role = await db.role.upsert({
      where: { key },
      update: {
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
      create: {
        key,
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
    });
    roleIds.set(key, role.id);

    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({
      data: definition.permissions.map((permissionKey) => ({
        roleId: role.id,
        permissionId: permissionIds.get(permissionKey)!,
      })),
      skipDuplicates: true,
    });
  }
  return roleIds;
}

async function seedOrganisation(): Promise<{
  locations: Map<string, string>;
  departments: Map<string, string>;
}> {
  const locations = new Map<string, string>();
  for (const location of LOCATIONS) {
    const row = await db.location.upsert({
      where: { slug: location.slug },
      update: { name: location.name, city: location.city },
      create: location,
    });
    locations.set(location.slug, row.id);
  }

  const departments = new Map<string, string>();
  for (const department of DEPARTMENTS) {
    const { parent, ...fields } = department;
    // Existing departments are left as administrators arranged them.
    const row = await db.department.upsert({
      where: { slug: department.slug },
      update: {},
      create: { ...fields, parentId: parent ? (departments.get(parent) ?? null) : null },
    });
    departments.set(department.slug, row.id);
  }
  return { locations, departments };
}

interface UserSeedInput {
  email: string;
  password: string;
  /** The first administrator chose their password; employees get a temporary one. */
  mustChangePassword: boolean;
  firstName: string;
  lastName: string;
  jobTitle: string;
  departmentId: string | null;
  locationId: string | null;
  phoneExt?: string;
  managerId?: string | null;
  birthDate?: string;
  hireDate?: string;
}

async function upsertUser(input: UserSeedInput): Promise<string> {
  const passwordHash = await hashPassword(input.password);
  const displayName = `${input.firstName} ${input.lastName}`;
  const profile = {
    firstName: input.firstName,
    lastName: input.lastName,
    displayName,
    jobTitle: input.jobTitle,
    departmentId: input.departmentId,
    locationId: input.locationId,
    phoneExt: input.phoneExt,
    managerId: input.managerId ?? null,
    birthDate: input.birthDate ? new Date(input.birthDate) : null,
    hireDate: input.hireDate ? new Date(input.hireDate) : null,
  };

  // An existing account is left as it is: re-running the seed must never reset
  // people to the seed password, reactivate leavers or undo profile edits made
  // in the app (job title, department, extension…). It only adds a missing
  // profile. A new account gets the seed password as a temporary one, to
  // change at first login.
  const user = await db.user.upsert({
    where: { email: input.email },
    update: {
      profile: { upsert: { update: {}, create: profile } },
    },
    create: {
      email: input.email,
      passwordHash,
      mustChangePassword: input.mustChangePassword,
      status: "ACTIVE",
      profile: { create: profile },
    },
  });
  return user.id;
}

async function assignRoles(
  userId: string,
  roleKeys: RoleKey[],
  roleIds: Map<RoleKey, string>,
  departmentId: string | null,
): Promise<void> {
  await db.userRole.deleteMany({ where: { userId } });
  await db.userRole.createMany({
    data: roleKeys.map((key) => ({
      userId,
      roleId: roleIds.get(key)!,
      // Department-scoped roles are scoped to the employee's own department.
      departmentId: key === "department_manager" ? departmentId : null,
    })),
  });
}

async function seedUsers(
  roleIds: Map<RoleKey, string>,
  locations: Map<string, string>,
  departments: Map<string, string>,
): Promise<void> {
  const adminId = await upsertUser({
    email: adminEmail!,
    password: adminPassword!,
    mustChangePassword: false,
    firstName: "Administrador",
    lastName: "MyCornelder",
    jobTitle: "Administrador de Sistema",
    departmentId: departments.get("tecnologias") ?? null,
    locationId: locations.get("edificio-administracao") ?? null,
  });
  await assignRoles(adminId, ["employee", "system_admin"], roleIds, null);

  const idsByEmail = new Map<string, string>();
  for (const employee of EMPLOYEES) {
    const departmentId = departments.get(employee.department) ?? null;
    const id = await upsertUser({
      email: employee.email,
      password: generateTemporaryPassword(),
      mustChangePassword: true,
      firstName: employee.firstName,
      lastName: employee.lastName,
      jobTitle: employee.jobTitle,
      departmentId,
      locationId: locations.get(employee.location) ?? null,
      phoneExt: employee.phoneExt,
      managerId: employee.managerEmail ? idsByEmail.get(employee.managerEmail) : null,
      birthDate: employee.birthDate,
      hireDate: employee.hireDate,
    });
    idsByEmail.set(employee.email, id);
    await assignRoles(id, employee.roles, roleIds, departmentId);
  }

  // Department heads
  const headOf = (slug: string, email: string) =>
    db.department.update({ where: { slug }, data: { headId: idsByEmail.get(email) } });
  await headOf("operacoes", "pedro.mutemba@cornelder.co.mz");
  await headOf("recursos-humanos", "ana.machava@cornelder.co.mz");
  await headOf("comunicacao", "carlos.nhaca@cornelder.co.mz");
}

async function seedTaxonomies(): Promise<void> {
  for (const category of CATEGORIES) {
    await db.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, colour: category.colour },
      create: category,
    });
  }
  for (const [index, category] of SERVICE_CATEGORIES.entries()) {
    await db.serviceCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, sortOrder: index },
      create: { ...category, sortOrder: index },
    });
  }
  for (const [index, category] of FEEDBACK_CATEGORIES.entries()) {
    await db.feedbackCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, sortOrder: index },
      create: { ...category, sortOrder: index },
    });
  }
}

const FOLDERS = [
  { slug: "politicas", name: "Políticas corporativas", sortOrder: 0 },
  { slug: "procedimentos", name: "Procedimentos operacionais", sortOrder: 1 },
  { slug: "formularios", name: "Formulários", sortOrder: 2 },
  { slug: "manuais", name: "Manuais", sortOrder: 3 },
  { slug: "seguranca", name: "Segurança e HSE", sortOrder: 4 },
];

interface SeedArticle {
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: string;
  authorEmail: string;
  department?: string;
  urgency?: "NORMAL" | "IMPORTANT" | "URGENT";
  isFeatured?: boolean;
  isPinned?: boolean;
  requiresReadConfirm?: boolean;
  daysAgo: number;
}

const ARTICLES: SeedArticle[] = [
  {
    slug: "nova-intranet-mycornelder",
    title: "Chegou o MyCornelder: tudo o que precisa, num só lugar",
    summary:
      "A nova intranet reúne notícias, directório, documentos e serviços num único espaço para toda a equipa.",
    body: "## A nossa equipa. O nosso espaço.\n\nO **MyCornelder** é o novo ponto de encontro digital da Cornelder de Moçambique. Aqui encontra:\n\n- Notícias e comunicados oficiais\n- O directório de colegas, por departamento e localização\n- O centro de documentos com políticas e procedimentos actualizados\n\nExplore o menu à esquerda e actualize o seu perfil em *O meu perfil*.",
    category: "institucional",
    authorEmail: "carlos.nhaca@cornelder.co.mz",
    isFeatured: true,
    isPinned: true,
    daysAgo: 1,
  },
  {
    slug: "politica-de-seguranca-portuaria-2026",
    title: "Política de Segurança Portuária 2026 — leitura obrigatória",
    summary:
      "A política revista entra em vigor a 1 de Dezembro. Todos os colaboradores devem confirmar a leitura.",
    body: "## O que muda\n\n1. Uso obrigatório de EPI em todas as áreas operacionais, incluindo visitantes.\n2. Novo procedimento de comunicação de incidentes em 15 minutos.\n3. Formação de reciclagem anual para operadores de equipamento.\n\nConsulte o documento completo no centro de documentos e confirme a leitura abaixo.",
    category: "seguranca",
    authorEmail: "carlos.nhaca@cornelder.co.mz",
    urgency: "IMPORTANT",
    requiresReadConfirm: true,
    daysAgo: 3,
  },
  {
    slug: "novo-horario-do-terminal-de-contentores",
    title: "Novo horário de operação do Terminal de Contentores",
    summary:
      "A partir de segunda-feira o terminal passa a operar em três turnos. Veja as implicações para a sua equipa.",
    body: "A Direcção de Operações informa que o Terminal de Contentores passa a operar **24 horas** em três turnos.\n\n| Turno | Horário |\n| --- | --- |\n| A | 06:00 – 14:00 |\n| B | 14:00 – 22:00 |\n| C | 22:00 – 06:00 |\n\nOs supervisores receberão as escalas até sexta-feira.",
    category: "operacoes",
    authorEmail: "pedro.mutemba@cornelder.co.mz",
    department: "operacoes",
    daysAgo: 6,
  },
  {
    slug: "campanha-de-vacinacao-contra-a-gripe",
    title: "Campanha de vacinação contra a gripe",
    summary:
      "Os Recursos Humanos organizam vacinação gratuita no posto médico da Beira e em Maputo.",
    body: "A vacinação decorre entre 20 e 28 de Novembro. Não é necessária marcação; basta apresentar o cartão de colaborador.\n\n- **Beira:** posto médico do porto, 08:00 – 16:00\n- **Maputo:** sala de reuniões 2, 09:00 – 13:00",
    category: "recursos-humanos",
    authorEmail: "ana.machava@cornelder.co.mz",
    daysAgo: 9,
  },
];

async function seedContent(): Promise<void> {
  for (const folder of FOLDERS) {
    await db.folder.upsert({
      where: { slug: folder.slug },
      update: { name: folder.name, sortOrder: folder.sortOrder },
      create: folder,
    });
  }

  const now = Date.now();
  for (const article of ARTICLES) {
    const [author, category, department] = await Promise.all([
      db.user.findUnique({ where: { email: article.authorEmail }, select: { id: true } }),
      db.category.findUnique({ where: { slug: article.category }, select: { id: true } }),
      article.department
        ? db.department.findUnique({
            where: { slug: article.department },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!author) continue;
    const publishedAt = new Date(now - article.daysAgo * 24 * 60 * 60 * 1000);
    const data = {
      title: article.title,
      summary: article.summary,
      body: article.body,
      status: "PUBLISHED" as const,
      urgency: article.urgency ?? "NORMAL",
      isFeatured: article.isFeatured ?? false,
      isPinned: article.isPinned ?? false,
      requiresReadConfirm: article.requiresReadConfirm ?? false,
      authorId: author.id,
      categoryId: category?.id ?? null,
      departmentId: department?.id ?? null,
      publishedAt,
    };
    await db.article.upsert({
      where: { slug: article.slug },
      update: data,
      create: { ...data, slug: article.slug },
    });
  }
}

interface SeedService {
  title: string;
  description: string;
  icon: string;
  url: string;
  isExternal: boolean;
  category: string;
  sortOrder: number;
}

const SERVICES: SeedService[] = [
  {
    title: "Pedido de férias",
    description: "Submeter e acompanhar pedidos de férias e ausências.",
    icon: "leave",
    url: "https://rh.cornelder.co.mz/ferias",
    isExternal: true,
    category: "rh",
    sortOrder: 0,
  },
  {
    title: "Recibos de vencimento",
    description: "Consultar recibos e declarações de rendimentos.",
    icon: "payroll",
    url: "https://rh.cornelder.co.mz/recibos",
    isExternal: true,
    category: "rh",
    sortOrder: 1,
  },
  {
    title: "Documentos de RH",
    description: "Formulários e políticas de Recursos Humanos.",
    icon: "forms",
    url: "/documents?folder=formularios",
    isExternal: false,
    category: "rh",
    sortOrder: 2,
  },
  {
    title: "Service Desk de TI",
    description: "Abrir pedidos de suporte e acompanhar o seu estado.",
    icon: "it",
    url: "https://suporte.cornelder.co.mz",
    isExternal: true,
    category: "ti",
    sortOrder: 0,
  },
  {
    title: "Reportar incidente de segurança",
    description: "Comunicar incidentes e quase-acidentes em 15 minutos.",
    icon: "safety",
    url: "https://hse.cornelder.co.mz/incidentes",
    isExternal: true,
    category: "hse",
    sortOrder: 0,
  },
  {
    title: "Políticas de HSE",
    description: "Procedimentos de saúde, segurança e ambiente.",
    icon: "health",
    url: "/documents?folder=seguranca",
    isExternal: false,
    category: "hse",
    sortOrder: 1,
  },
  {
    title: "Plataforma de formação",
    description: "Cursos obrigatórios e formação contínua.",
    icon: "training",
    url: "https://formacao.cornelder.co.mz",
    isExternal: true,
    category: "formacao",
    sortOrder: 0,
  },
  {
    title: "Sistema de operações do terminal",
    description: "Planeamento de navios e movimentação de contentores.",
    icon: "operations",
    url: "https://tos.cornelder.co.mz",
    isExternal: true,
    category: "operacional",
    sortOrder: 0,
  },
];

interface SeedEvent {
  slug: string;
  title: string;
  description: string;
  kind: "MEETING" | "TRAINING" | "SOCIAL" | "CORPORATE" | "OTHER";
  daysFromNow: number;
  hour: number;
  durationHours: number;
  locationText: string;
  organiserEmail: string;
  department?: string;
  capacity?: number;
}

const EVENTS: SeedEvent[] = [
  {
    slug: "formacao-seguranca-portuaria-2026",
    title: "Formação: Política de Segurança Portuária 2026",
    description:
      "Sessão obrigatória sobre as alterações à política de segurança.\n\n- Novos requisitos de EPI\n- Comunicação de incidentes\n- Perguntas e respostas",
    kind: "TRAINING",
    daysFromNow: 4,
    hour: 9,
    durationHours: 2,
    locationText: "Sala de formação, Edifício Administrativo",
    organiserEmail: "carlos.nhaca@cornelder.co.mz",
    capacity: 40,
  },
  {
    slug: "reuniao-geral-operacoes-novembro",
    title: "Reunião geral de Operações",
    description:
      "Balanço mensal das operações do terminal e planeamento dos novos turnos.",
    kind: "MEETING",
    daysFromNow: 7,
    hour: 14,
    durationHours: 1,
    locationText: "Auditório do Porto",
    organiserEmail: "pedro.mutemba@cornelder.co.mz",
    department: "operacoes",
  },
  {
    slug: "jantar-de-fim-de-ano-2026",
    title: "Jantar de fim de ano",
    description:
      "Celebração de fim de ano com toda a equipa da Cornelder de Moçambique. Confirme a sua presença.",
    kind: "SOCIAL",
    daysFromNow: 30,
    hour: 19,
    durationHours: 4,
    locationText: "Clube Náutico da Beira",
    organiserEmail: "ana.machava@cornelder.co.mz",
    capacity: 250,
  },
];

async function seedEngagement(): Promise<void> {
  const categories = new Map(
    (await db.serviceCategory.findMany({ select: { id: true, slug: true } })).map(
      (row) => [row.slug, row.id],
    ),
  );
  for (const service of SERVICES) {
    const existing = await db.serviceLink.findFirst({
      where: { title: service.title },
      select: { id: true },
    });
    const data = {
      title: service.title,
      description: service.description,
      icon: service.icon,
      url: service.url,
      isExternal: service.isExternal,
      categoryId: categories.get(service.category) ?? null,
      sortOrder: service.sortOrder,
      isActive: true,
    };
    if (existing) await db.serviceLink.update({ where: { id: existing.id }, data });
    else await db.serviceLink.create({ data });
  }

  const now = new Date();
  for (const event of EVENTS) {
    const [organiser, department] = await Promise.all([
      db.user.findUnique({
        where: { email: event.organiserEmail },
        select: { id: true },
      }),
      event.department
        ? db.department.findUnique({
            where: { slug: event.department },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!organiser) continue;
    const startsAt = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + event.daysFromNow,
        event.hour - 2,
      ),
    );
    const endsAt = new Date(startsAt.getTime() + event.durationHours * 60 * 60 * 1000);
    const data = {
      title: event.title,
      description: event.description,
      kind: event.kind,
      startsAt,
      endsAt,
      locationText: event.locationText,
      organiserId: organiser.id,
      departmentId: department?.id ?? null,
      status: "PUBLISHED" as const,
      rsvpEnabled: true,
      capacity: event.capacity ?? null,
    };
    await db.event.upsert({
      where: { slug: event.slug },
      update: data,
      create: { ...data, slug: event.slug },
    });
  }

  const [ana, carlos, luisa, pedro] = await Promise.all(
    [
      "ana.machava@cornelder.co.mz",
      "carlos.nhaca@cornelder.co.mz",
      "luisa.cossa@cornelder.co.mz",
      "pedro.mutemba@cornelder.co.mz",
    ].map((email) => db.user.findUnique({ where: { email }, select: { id: true } })),
  );
  const existingRecognition = await db.recognitionPost.count();
  if (existingRecognition === 0 && ana && carlos && luisa && pedro) {
    await db.recognitionPost.createMany({
      data: [
        {
          kind: "ACHIEVEMENT",
          title: "Recorde de movimentação no Terminal de Contentores",
          body: "Parabéns à equipa do turno B pelo recorde de movimentos por hora esta semana!",
          authorId: pedro.id,
          recipientId: luisa.id,
          moderation: "APPROVED",
          moderatedById: carlos.id,
          moderatedAt: now,
          publishedAt: now,
        },
        {
          kind: "THANK_YOU",
          title: "Obrigada pelo apoio no lançamento do MyCornelder",
          body: null,
          authorId: ana.id,
          recipientId: carlos.id,
          moderation: "APPROVED",
          moderatedById: carlos.id,
          moderatedAt: now,
          publishedAt: now,
        },
      ],
    });
  }
}

async function main(): Promise<void> {
  const roleIds = await seedPermissionsAndRoles();
  const { locations, departments } = await seedOrganisation();
  await seedUsers(roleIds, locations, departments);
  await seedTaxonomies();
  await seedContent();
  await seedEngagement();
  process.stdout.write(
    `Seed complete: ${roleIds.size} roles, ${departments.size} departments, ${EMPLOYEES.length + 1} users.\n`,
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(
      `Seed failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
