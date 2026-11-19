import { getToolSeo } from "@/config/tool-seo";

export default function WorkspaceGuide({ slug }: { slug: string }) {
  const guide = getToolSeo(slug);
  if (!guide) return null;
  return (
    <div className="max-w-2xl space-y-4 rounded-xl border border-zinc-200 p-4 text-sm leading-6 text-zinc-700">
      <ol className="list-decimal space-y-1 pl-5">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <dl className="space-y-2">
        {guide.faqs.map(({ question, answer }) => (
          <div key={question}>
            <dt className="font-semibold">{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
