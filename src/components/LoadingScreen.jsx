import { BrandMark } from './Brand';

/** A calm placeholder while the first data arrives. */
export function LoadingScreen({ label = 'Loading…' }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6" role="status">
      <div className="flex flex-col items-center gap-3 text-neutral-600">
        <BrandMark className="size-10" />
        <p>{label}</p>
      </div>
    </div>
  );
}
