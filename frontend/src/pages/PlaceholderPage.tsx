interface PlaceholderPageProps {
  title: string;
  description: string;
  sliceLabel: string;
}

export default function PlaceholderPage({
  title,
  description,
  sliceLabel,
}: PlaceholderPageProps) {
  return (
    <div className="rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-8 shadow-sm">
      <span className="inline-block rounded-full bg-yellow_green-800 px-3 py-1 text-xs font-semibold text-yellow_green-100">
        {sliceLabel}
      </span>
      <h2 className="mt-3 text-xl font-bold text-hunter_green-200">{title}</h2>
      <p className="mt-2 text-sm text-hunter_green-300">{description}</p>
    </div>
  );
}
