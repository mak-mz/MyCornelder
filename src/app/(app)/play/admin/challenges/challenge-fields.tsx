import { getTranslations } from "next-intl/server";
import { MediaField } from "@/components/media/media-field";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toMaputoDateTimeLocal } from "@/lib/maputo-time";
import {
  CHALLENGE_SCOPES,
  CHALLENGE_TYPES,
  VALIDATION_METHODS,
} from "@/modules/play/kinds";

export interface ChallengeFieldValues {
  id?: string;
  title: string;
  description: string;
  instructions: string | null;
  requirements: string | null;
  categoryId: string;
  type: string;
  scope: string;
  validationMethod: string;
  scoringRuleId: string | null;
  xpReward: number;
  startsAt: Date;
  endsAt: Date | null;
  maxParticipants: number | null;
  passingScore: number | null;
  maxAttempts: number;
  coverMediaId: string | null;
  isFeatured: boolean;
}

interface ChallengeFieldsProps {
  values: ChallengeFieldValues;
  categories: { id: string; name: string }[];
  rules: { id: string; name: string; xp: number }[];
}

/** Fields of the challenge form (server-rendered inside PlayActionForm). */
export async function ChallengeFields({
  values,
  categories,
  rules,
}: ChallengeFieldsProps) {
  const t = await getTranslations("play");
  return (
    <>
      {values.id ? <input type="hidden" name="challengeId" value={values.id} /> : null}
      <FormField id="ch-title" label={t("fields.title")} required>
        <Input
          id="ch-title"
          name="title"
          defaultValue={values.title}
          maxLength={140}
          required
        />
      </FormField>
      <FormField
        id="ch-description"
        label={t("fields.description")}
        hint={t("admin.form.descriptionHint")}
        required
      >
        <Textarea
          id="ch-description"
          name="description"
          defaultValue={values.description}
          maxLength={600}
          rows={3}
          required
        />
      </FormField>
      <FormField
        id="ch-instructions"
        label={t("fields.instructions")}
        hint={t("admin.form.instructionsHint")}
      >
        <Textarea
          id="ch-instructions"
          name="instructions"
          defaultValue={values.instructions ?? ""}
          maxLength={8000}
          rows={8}
        />
      </FormField>
      <FormField id="ch-requirements" label={t("fields.requirements")}>
        <Textarea
          id="ch-requirements"
          name="requirements"
          defaultValue={values.requirements ?? ""}
          maxLength={1000}
          rows={2}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="ch-category" label={t("fields.categoryId")} required>
          <Select
            id="ch-category"
            name="categoryId"
            defaultValue={values.categoryId}
            required
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="ch-type" label={t("fields.type")} hint={t("admin.form.typeHint")}>
          <Select id="ch-type" name="type" defaultValue={values.type}>
            {CHALLENGE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`types.${type}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="ch-validation"
          label={t("fields.validationMethod")}
          hint={t("admin.form.validationHint")}
        >
          <Select
            id="ch-validation"
            name="validationMethod"
            defaultValue={values.validationMethod}
          >
            {VALIDATION_METHODS.map((method) => (
              <option key={method} value={method}>
                {t(`validation.${method}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="ch-scope"
          label={t("fields.scope")}
          hint={t("admin.form.scopeHint")}
        >
          <Select id="ch-scope" name="scope" defaultValue={values.scope}>
            {CHALLENGE_SCOPES.map((scope) => (
              <option key={scope} value={scope}>
                {t(`scope.${scope}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="ch-rule"
          label={t("fields.scoringRuleId")}
          hint={t("admin.form.ruleHint")}
        >
          <Select
            id="ch-rule"
            name="scoringRuleId"
            defaultValue={values.scoringRuleId ?? ""}
          >
            <option value="">{t("admin.form.customXp")}</option>
            {rules.map((rule) => (
              <option key={rule.id} value={rule.id}>
                {rule.name} ({rule.xp} XP)
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="ch-xp" label={t("fields.xpReward")} hint={t("admin.form.xpHint")}>
          <Input
            id="ch-xp"
            name="xpReward"
            type="number"
            min={0}
            max={10000}
            defaultValue={values.xpReward}
          />
        </FormField>
        <FormField id="ch-starts" label={t("fields.startsAt")} required>
          <Input
            id="ch-starts"
            name="startsAt"
            type="datetime-local"
            defaultValue={toMaputoDateTimeLocal(values.startsAt)}
            required
          />
        </FormField>
        <FormField id="ch-ends" label={t("fields.endsAt")}>
          <Input
            id="ch-ends"
            name="endsAt"
            type="datetime-local"
            defaultValue={toMaputoDateTimeLocal(values.endsAt)}
          />
        </FormField>
        <FormField
          id="ch-max"
          label={t("fields.maxParticipants")}
          hint={t("admin.form.maxHint")}
        >
          <Input
            id="ch-max"
            name="maxParticipants"
            type="number"
            min={1}
            defaultValue={values.maxParticipants ?? ""}
          />
        </FormField>
        <FormField
          id="ch-passing"
          label={t("fields.passingScore")}
          hint={t("admin.form.passingHint")}
        >
          <Input
            id="ch-passing"
            name="passingScore"
            type="number"
            min={0}
            max={100}
            defaultValue={values.passingScore ?? 70}
          />
        </FormField>
        <FormField id="ch-attempts" label={t("fields.maxAttempts")}>
          <Input
            id="ch-attempts"
            name="maxAttempts"
            type="number"
            min={1}
            max={20}
            defaultValue={values.maxAttempts}
          />
        </FormField>
      </div>
      <MediaField
        name="coverMediaId"
        purpose="playCover"
        label={t("fields.coverMediaId")}
        defaultValue={
          values.coverMediaId ? { id: values.coverMediaId, kind: "image" } : null
        }
      />
      <Checkbox
        id="ch-featured"
        name="isFeatured"
        defaultChecked={values.isFeatured}
        label={t("fields.isFeatured")}
        description={t("admin.form.featuredHint")}
      />
    </>
  );
}
