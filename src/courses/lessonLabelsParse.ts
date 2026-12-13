import { validLabels } from "../../supabase/functions/_shared/contentWorkspaceContract.ts";

// CL4: `labels` on a published lesson are optional and tolerant. Labels that fail the contract (a newer or damaged file) are dropped on
// their own; the lesson stays, exactly as for a file that has no labels. Kept apart from contentSnapshot.ts so a Node test can load it.
export function dropInvalidLabels<T extends Record<string, unknown>>(lesson: T): T {
  if (lesson.labels === undefined || validLabels(lesson.labels)) return lesson;
  const { labels: _dropped, ...rest } = lesson;
  return rest as T;
}
