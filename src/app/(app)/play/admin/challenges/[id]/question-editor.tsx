import { Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveQuestionAction } from "@/modules/play/admin-actions";
import { QUESTION_KINDS } from "@/modules/play/kinds";
import { TRUE_FALSE_OPTIONS } from "@/modules/play/quiz";

const OPTION_SLOTS = 6;

interface Question {
  id: string;
  prompt: string;
  kind: string;
  options: string[];
  correctIndex: number;
}

interface QuestionEditorProps {
  challengeId: string;
  questions: Question[];
  deleteAction: (challengeId: string, questionId: string) => Promise<void>;
}

async function QuestionFields({
  challengeId,
  question,
  prefix,
}: {
  challengeId: string;
  question: Question | null;
  prefix: string;
}) {
  const t = await getTranslations("play.admin.quiz");
  const options = question?.options ?? [];
  return (
    <>
      <input type="hidden" name="challengeId" value={challengeId} />
      {question ? <input type="hidden" name="questionId" value={question.id} /> : null}
      <FormField id={`${prefix}-prompt`} label={t("prompt")} required>
        <Textarea
          id={`${prefix}-prompt`}
          name="prompt"
          defaultValue={question?.prompt ?? ""}
          rows={2}
          maxLength={500}
          required
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${prefix}-kind`} label={t("kind")} hint={t("kindHint")}>
          <Select
            id={`${prefix}-kind`}
            name="kind"
            defaultValue={question?.kind ?? "SINGLE_CHOICE"}
          >
            {QUESTION_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id={`${prefix}-correct`} label={t("correct")}>
          <Select
            id={`${prefix}-correct`}
            name="correctIndex"
            defaultValue={String(question?.correctIndex ?? 0)}
          >
            {Array.from({ length: OPTION_SLOTS }, (_, index) => (
              <option key={index} value={index}>
                {t("optionN", { n: index + 1 })}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("options")}</legend>
        {Array.from({ length: OPTION_SLOTS }, (_, index) => (
          <Input
            key={index}
            name="options"
            aria-label={t("optionN", { n: index + 1 })}
            placeholder={
              index < 2
                ? `${t("optionN", { n: index + 1 })} · ${TRUE_FALSE_OPTIONS[index] ?? ""}`
                : t("optionalOption")
            }
            defaultValue={options[index] ?? ""}
            maxLength={200}
          />
        ))}
      </fieldset>
    </>
  );
}

/** Quiz questions; the correct option is kept on the server only. */
export async function QuestionEditor({
  challengeId,
  questions,
  deleteAction,
}: QuestionEditorProps) {
  const t = await getTranslations("play.admin.quiz");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title", { count: questions.length })}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {questions.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : null}
        {questions.map((question, index) => (
          <details key={question.id} className="border-border rounded-md border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              {index + 1}. {question.prompt}
            </summary>
            <div className="mt-3 space-y-3">
              <PlayActionForm
                action={saveQuestionAction}
                submitLabel={t("save")}
                size="sm"
                successMessage={t("saved")}
              >
                <QuestionFields
                  challengeId={challengeId}
                  question={question}
                  prefix={`q-${question.id}`}
                />
              </PlayActionForm>
              <form action={deleteAction.bind(null, challengeId, question.id)}>
                <Button type="submit" variant="ghost" size="sm" className="text-danger">
                  <Trash2 aria-hidden="true" />
                  {t("delete")}
                </Button>
              </form>
            </div>
          </details>
        ))}
        <div className="border-border border-t pt-4">
          <h3 className="mb-3 text-sm font-semibold">{t("add")}</h3>
          <PlayActionForm
            action={saveQuestionAction}
            submitLabel={t("addButton")}
            size="sm"
            successMessage={t("saved")}
          >
            <QuestionFields challengeId={challengeId} question={null} prefix="q-new" />
          </PlayActionForm>
        </div>
      </CardContent>
    </Card>
  );
}
