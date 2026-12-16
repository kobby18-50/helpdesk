import { Spinner } from "@/components/ui/spinner";

/** Centred spinner shown while a page waits on data (e.g. the session). */
export function PageSpinner() {
  return (
    <div className="mt-16 flex justify-center">
      <Spinner className="size-6 text-muted-foreground" />
    </div>
  );
}
