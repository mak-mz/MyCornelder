import { type Principal, can, canInDepartment } from "@/modules/authorization/policy";

export interface ArticleOwnership {
  authorId: string;
  departmentId: string | null;
}

/** May edit the article's content and metadata. */
export function canEditArticle(principal: Principal, article: ArticleOwnership): boolean {
  if (can(principal, "news:publish")) return true;
  if (
    article.departmentId &&
    canInDepartment(principal, "news:manage_department", article.departmentId)
  ) {
    return true;
  }
  return article.authorId === principal.userId && can(principal, "news:create");
}

/** May publish / schedule / archive the article. */
export function canPublishArticle(
  principal: Principal,
  article: ArticleOwnership,
): boolean {
  if (can(principal, "news:publish")) return true;
  return Boolean(
    article.departmentId &&
    canInDepartment(principal, "news:manage_department", article.departmentId),
  );
}

/** May open the editorial area at all. */
export function canAccessEditorial(principal: Principal): boolean {
  return (
    can(principal, "news:create") ||
    can(principal, "news:publish") ||
    can(principal, "news:manage_department")
  );
}

/** Departments a department-scoped manager may target. `null` = unrestricted. */
export function manageableDepartmentIds(principal: Principal): string[] | null {
  if (can(principal, "news:publish")) return null;
  return principal.roles
    .filter(
      (role) => role.permissions.includes("news:manage_department") && role.departmentId,
    )
    .map((role) => role.departmentId as string);
}
