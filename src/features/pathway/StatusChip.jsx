import { BadgeCheck, CheckCircle2, Circle, CircleDashed, Hourglass, ScrollText } from "lucide-react";
import { STATUS } from "./pathway";

// DESIGN_PRINCIPLES §2.5: every status has an icon and text, never colour alone.
const LOOK = {
  [STATUS.required]: { icon: Circle, label: "Required", tone: "required" },
  [STATUS.inProgress]: { icon: CircleDashed, label: "In progress", tone: "progress" },
  [STATUS.completed]: { icon: CheckCircle2, label: "Completed", tone: "done" },
  [STATUS.creditedTest]: { icon: BadgeCheck, label: "Credited via test", tone: "credited" },
  [STATUS.creditedCredential]: { icon: ScrollText, label: "Credited via credential", tone: "credited" },
  [STATUS.pending]: { icon: Hourglass, label: "Credit pending", tone: "pending" },
};

export function StatusChip({ status }) {
  const look = LOOK[status] || LOOK[STATUS.required];
  const Icon = look.icon;
  return (
    <span className={`pw-chip pw-chip--${look.tone}`}>
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
      {look.label}
    </span>
  );
}

export function statusLabel(status) {
  return (LOOK[status] || LOOK[STATUS.required]).label;
}
