import { getListQuestionsQueryKey, useImportQuestions, useListQuestions, type Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ChangeEvent } from "react";
import { Card, Shell } from "../../components/Shell.tsx";

type Errors = { row: number; column: string; message: string }[];

/**
 * Admins upload the Questions sheet (File > Download > Comma-separated values). Every row is checked;
 * if one fails, nothing changes and the list of problems is shown row by row.
 */
export function QuestionsPage({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const current = useListQuestions({ query: { queryKey: getListQuestionsQueryKey() } });
  const importSheet = useImportQuestions();
  const [result, setResult] = useState<{ published: boolean; version: number | null; activeCount: number | null; errors: Errors }>();
  const [message, setMessage] = useState<string>();

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again after a fix
    if (!file) return;
    setResult(undefined);
    setMessage(undefined);
    try {
      const csv = await file.text();
      const res = await importSheet.mutateAsync({ data: { csv } });
      if (res.status === 200) {
        setResult(res.data);
        await queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
      } else if (res.status === 422) {
        setResult(res.data);
      } else {
        setMessage(res.data.error);
      }
    } catch {
      setMessage("The sheet couldn't be sent. Check your connection and try again.");
    }
  }

  const version = current.data?.status === 200 ? current.data.data.version : null;
  const count = current.data?.status === 200 ? current.data.data.questions.length : 0;

  return (
    <Shell me={me} title="Questionnaire">
      <p className="-mt-2 text-sm text-ink-soft">
        {version === null
          ? "No questions are published yet."
          : `Version ${version} is live with ${count} active question${count === 1 ? "" : "s"}.`}
      </p>
      <Card title="Update from the sheet">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>In the Questions sheet, choose File, then Download, then Comma-separated values (.csv).</li>
          <li>Choose that file below. Nothing changes unless every row passes.</li>
        </ol>
        <label className="mt-3 flex flex-col gap-2 text-sm font-medium">
          Questions file (.csv)
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFile}
            disabled={importSheet.isPending}
            className="text-sm font-normal file:mr-3 file:rounded-xl file:border-0 file:bg-brand-700 file:px-4 file:py-2 file:text-white"
          />
        </label>
        {importSheet.isPending && <p className="mt-3 text-sm text-ink-soft">Checking the sheet…</p>}
        {message && <p role="alert" className="mt-3 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{message}</p>}
      </Card>
      {result?.published && (
        <p role="status" className="rounded-xl bg-good-soft px-4 py-3 text-sm text-good">
          Version {result.version} is live with {result.activeCount} active questions.
        </p>
      )}
      {result && !result.published && (
        <Card title={`Not published: ${result.errors.length} problem${result.errors.length === 1 ? "" : "s"} to fix`}>
          <ul className="flex flex-col gap-2 text-sm">
            {result.errors.map((e, i) => (
              <li key={i} className="rounded-xl bg-bad-soft px-3 py-2 text-bad">
                Row {e.row}{e.column ? `, ${e.column}` : ""}: {e.message}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Shell>
  );
}
