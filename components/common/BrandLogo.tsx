import { cn } from "@/lib/utils";

export default function BrandLogo({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims =
    size === "sm"
      ? "h-8 w-8 rounded-lg"
      : size === "lg"
        ? "h-12 w-12 rounded-2xl"
        : "h-10 w-10 rounded-xl";

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center bg-accent text-white shadow-sm",
        dims,
        className
      )}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 40 40"
        fill="none"
        className="h-2/3 w-2/3"
      >
        <rect x="18.5" y="7" width="3" height="8" rx="1.2" fill="currentColor" />
        <rect x="16" y="9.5" width="8" height="3" rx="1.2" fill="currentColor" />
        <path
          d="M8.5 30 V21 C8.5 17.2 14.2 17.2 16.5 21.6 L20 28.2 L23.5 21.6 C25.8 17.2 31.5 17.2 31.5 21 V30"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
