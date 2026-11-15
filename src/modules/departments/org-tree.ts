/** A person as shown in the org chart. */
export interface OrgPerson {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
}

export interface OrgBrigade {
  id: string;
  name: string;
  leader: OrgPerson | null;
  /** Everyone in the brigade except its chief. */
  members: OrgPerson[];
}

export interface OrgUnit {
  id: string;
  slug: string;
  name: string;
  head: OrgPerson | null;
  /** People placed directly in the unit: not its head, not in a brigade. */
  people: OrgPerson[];
  brigades: OrgBrigade[];
  children: OrgUnit[];
  /** Distinct people in the unit and every unit below it. */
  total: number;
}

export interface OrgSource {
  departments: readonly {
    id: string;
    slug: string;
    name: string;
    parentId: string | null;
    headId: string | null;
    sortOrder: number;
  }[];
  brigades: readonly {
    id: string;
    departmentId: string;
    name: string;
    leaderId: string | null;
    sortOrder: number;
  }[];
  people: readonly (OrgPerson & {
    departmentId: string | null;
    brigadeId: string | null;
  })[];
}

const byOrderThenName = (
  a: { sortOrder: number; name: string },
  b: { sortOrder: number; name: string },
) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt");

const byName = (a: OrgPerson, b: OrgPerson) =>
  a.displayName.localeCompare(b.displayName, "pt");

function toPerson({ userId, displayName, jobTitle, photoUrl }: OrgPerson): OrgPerson {
  return { userId, displayName, jobTitle, photoUrl };
}

/**
 * The org chart below one department: its head, sub-units, brigades and
 * people. Brigade membership wins over the person's own unit, so a worker
 * appears once, inside their brigade.
 */
export function buildOrgTree(rootId: string, source: OrgSource): OrgUnit | null {
  const peopleById = new Map(source.people.map((p) => [p.userId, p]));
  const brigadeIds = new Set(source.brigades.map((b) => b.id));
  const lookup = (id: string | null) => {
    const found = id ? peopleById.get(id) : undefined;
    return found ? toPerson(found) : null;
  };

  const build = (id: string, seen: ReadonlySet<string>): OrgUnit | null => {
    const unit = source.departments.find((d) => d.id === id);
    if (!unit || seen.has(id)) return null;
    const path = new Set([...seen, id]);

    const brigades = source.brigades
      .filter((b) => b.departmentId === id)
      .toSorted(byOrderThenName)
      .map((b) => ({
        id: b.id,
        name: b.name,
        leader: lookup(b.leaderId),
        members: source.people
          .filter((p) => p.brigadeId === b.id && p.userId !== b.leaderId)
          .map(toPerson)
          .toSorted(byName),
      }));
    const people = source.people
      .filter(
        (p) =>
          p.departmentId === id &&
          p.userId !== unit.headId &&
          !(p.brigadeId && brigadeIds.has(p.brigadeId)),
      )
      .map(toPerson)
      .toSorted(byName);
    const children = source.departments
      .filter((d) => d.parentId === id && !path.has(d.id))
      .toSorted(byOrderThenName)
      .flatMap((d) => build(d.id, path) ?? []);

    const head = lookup(unit.headId);
    const everyone = new Set<string>([
      ...(head ? [head.userId] : []),
      ...people.map((p) => p.userId),
      ...brigades.flatMap((b) => [
        ...(b.leader ? [b.leader.userId] : []),
        ...b.members.map((m) => m.userId),
      ]),
    ]);
    const below = children.reduce((sum, child) => sum + child.total, 0);
    return {
      id,
      slug: unit.slug,
      name: unit.name,
      head,
      people,
      brigades,
      children,
      total: everyone.size + below,
    };
  };

  return build(rootId, new Set());
}
