export function SampleTag() {
  return (
    <span
      title="Sample data for development. Not a real listing."
      className="inline-flex items-center rounded border border-dashed border-warning bg-warning/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[oklch(0.45_0.1_70)]"
    >
      Sample
    </span>
  );
}

export function SampleDataNotice() {
  return (
    <div className="border-b border-warning/40 bg-warning/10 text-center text-xs text-[oklch(0.4_0.08_70)]">
      <p className="mx-auto max-w-7xl px-4 py-1.5">
        Development preview. Listings tagged <strong>Sample</strong> are invented test data. All
        other listings come from public business listings and have not yet been checked by DoctorDM.
      </p>
    </div>
  );
}
