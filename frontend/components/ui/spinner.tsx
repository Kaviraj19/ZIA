export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[--background]">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
    </div>
  );
}
