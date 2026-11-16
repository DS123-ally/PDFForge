import { Button } from "@/components/ui/button";

type MobileActionBarProps = {
  disabled?: boolean;
  label: string;
  onClick?: () => void;
  visible?: boolean;
};

export function MobileActionBar({
  disabled = true,
  label,
  onClick,
  visible = true,
}: MobileActionBarProps) {
  if (!visible) return null;
  return (
    <div
      data-mobile-action-bar
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 p-3 backdrop-blur md:hidden"
      style={{
        paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <Button
        className="min-h-11 w-full text-base"
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        {label}
      </Button>
    </div>
  );
}
