/**
 * Permission catalogue. Keys follow `<resource>:<action>` and are the single
 * source of truth for the seed script, the policy layer and the UI.
 */
export const PERMISSIONS = {
  // Profile & directory
  "profile:update_own": "Edit own profile",
  "directory:view": "View the employee directory",
  "directory:view_private_fields": "View privacy-restricted profile fields",
  "employees:manage": "Create, edit and deactivate employees",

  // News
  "news:view": "Read published news",
  "news:create": "Create news drafts",
  "news:publish": "Publish, schedule and archive news",
  "news:manage_department": "Publish news for own department",
  "news:moderate_comments": "Moderate comments and reactions",

  // Documents
  "documents:view": "View permitted documents",
  "documents:upload": "Upload documents and new versions",
  "documents:manage": "Organise folders, versions and access rules",
  "documents:view_access_log": "View document access logs",

  // Events
  "events:view": "View events",
  "events:rsvp": "RSVP to events",
  "events:manage": "Create and manage events",
  "events:manage_department": "Manage events for own department",

  // Departments
  "departments:view": "View department pages",
  "departments:manage": "Create and edit departments",
  "departments:manage_own": "Edit own department page",

  // Services
  "services:view": "View services and quick links",
  "services:manage": "Manage services and quick links",

  // Feedback
  "feedback:submit": "Submit feedback",
  "feedback:review": "Review and respond to feedback",

  // Recognition
  "recognition:view": "View recognition posts",
  "recognition:create": "Create recognition posts",
  "recognition:moderate": "Moderate recognition posts",

  // CdM Play (gamification)
  "play:view": "View CdM Play, leaderboards and achievements",
  "play:participate": "Take part in CdM Play challenges",
  "play:validate": "Approve or reject CdM Play participations",
  "play:manage": "Manage CdM Play challenges, badges, points and reports",

  // CdM Pulse (corporate social network)
  "pulse:view": "View CdM Pulse",
  "pulse:post": "Publish, comment and react in CdM Pulse",
  "pulse:announce": "Publish and pin CdM Pulse announcements",
  "pulse:moderate": "Moderate CdM Pulse posts, comments and reports",
  "pulse:groups_create": "Create CdM Pulse communities",
  "pulse:groups_manage": "Manage all CdM Pulse communities and their administrators",
  "pulse:analytics": "View CdM Pulse engagement statistics",
  "ideas:submit": "Submit ideas and suggestions",
  "ideas:review": "Review ideas and update their status",

  // CdM Cards (digital business cards)
  "cards:view_own": "View own business card and download its passes and QR code",
  "cards:edit_own": "Edit the business card fields the template allows",
  "cards:issue": "Issue, suspend, revoke and reassign business cards",
  "cards:manage_templates": "Design business card templates, wallet passes and QR codes",
  "cards:view_analytics": "View business card scan statistics",

  // On-call (piquete) and emergency contacts
  "oncall:manage": "Publish the weekly on-call table and emergency contacts",

  // Canteen
  "menu:manage": "Publish the canteen's weekly menu",

  // HR
  "hr:manage_onboarding": "Manage onboarding content",

  // Administration
  "admin:access": "Access the administration area",
  "admin:roles": "Manage roles and permissions",
  "admin:settings": "Change system settings",
  "admin:audit_log": "View the audit log",
  "admin:integrations": "Manage integrations",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

/** Permissions every authenticated employee receives. */
export const EMPLOYEE_PERMISSIONS: readonly PermissionKey[] = [
  "profile:update_own",
  "directory:view",
  "news:view",
  "documents:view",
  "events:view",
  "events:rsvp",
  "departments:view",
  "services:view",
  "feedback:submit",
  "recognition:view",
  "recognition:create",
  "play:view",
  "play:participate",
  "pulse:view",
  "pulse:post",
  "ideas:submit",
  "cards:view_own",
  "cards:edit_own",
];

export interface RoleDefinition {
  name: string;
  description: string;
  permissions: readonly PermissionKey[];
}

/** System roles. `key` is stable; names are shown to users (pt-PT). */
export const ROLES = {
  employee: {
    name: "Colaborador",
    description: "Acesso base a notícias, documentos, eventos e directório.",
    permissions: EMPLOYEE_PERMISSIONS,
  },
  department_manager: {
    name: "Gestor de Departamento",
    description: "Publica e gere conteúdos do seu departamento.",
    permissions: [
      ...EMPLOYEE_PERMISSIONS,
      "news:create",
      "news:manage_department",
      "events:manage_department",
      "departments:manage_own",
      "pulse:groups_create",
    ],
  },
  hr_team: {
    name: "Recursos Humanos",
    description: "Gere perfis, directório, reconhecimento e documentos de RH.",
    permissions: [
      ...EMPLOYEE_PERMISSIONS,
      "directory:view_private_fields",
      "employees:manage",
      "documents:upload",
      "recognition:moderate",
      "hr:manage_onboarding",
      "feedback:review",
      "play:validate",
      "play:manage",
      "pulse:groups_create",
      "pulse:analytics",
      "ideas:review",
      "menu:manage",
      "cards:issue",
      "admin:access",
    ],
  },
  communications_team: {
    name: "Comunicação",
    description: "Cria, agenda e publica notícias, campanhas e media.",
    permissions: [
      ...EMPLOYEE_PERMISSIONS,
      "news:create",
      "news:publish",
      "news:moderate_comments",
      "events:manage",
      "recognition:moderate",
      "play:manage",
      "pulse:announce",
      "pulse:moderate",
      "pulse:groups_create",
      "pulse:groups_manage",
      "pulse:analytics",
      "oncall:manage",
      "menu:manage",
      "cards:issue",
      "cards:manage_templates",
      "cards:view_analytics",
      "admin:access",
    ],
  },
  document_manager: {
    name: "Gestor Documental",
    description: "Carrega, organiza e controla o acesso a documentos.",
    permissions: [
      ...EMPLOYEE_PERMISSIONS,
      "documents:upload",
      "documents:manage",
      "documents:view_access_log",
      "admin:access",
    ],
  },
  system_admin: {
    name: "Administrador de Sistema",
    description: "Administração total da plataforma.",
    permissions: ALL_PERMISSION_KEYS,
  },
} as const satisfies Record<string, RoleDefinition>;

export type RoleKey = keyof typeof ROLES;

export const ROLE_KEYS = Object.keys(ROLES) as RoleKey[];
