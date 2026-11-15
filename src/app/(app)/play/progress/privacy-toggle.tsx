import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { setLeaderboardVisibilityAction } from "@/modules/play/actions";

/** Plain form: works before hydration and needs no client JavaScript. */
export async function PrivacyToggle({ visible }: { visible: boolean }) {
  const t = await getTranslations("play.progress");
  return (
    <form action={setLeaderboardVisibilityAction}>
      <input type="hidden" name="visible" value={visible ? "false" : "true"} />
      <Button type="submit" variant="secondary" size="sm">
        {visible ? t("hideMe") : t("showMe")}
      </Button>
    </form>
  );
}
