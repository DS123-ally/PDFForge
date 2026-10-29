import { Button } from "@/components/ui/button";

type MobileActionBarProps = {
  disabled?: boolean;
  label: string;
  onClick?: () => void;
};

export function MobileActionBar({
  disabled = true,
  label,
  onClick,
}: MobileActionBarProps) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 p-3 backdrop-blur md:hidden"
      style={{
        paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <Button
        className="w-full"
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        {label}
      </Button>
    </div>
  );
}
