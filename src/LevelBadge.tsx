import { useUI } from "./ui";

// Only verified FACEIT levels reach this component. A high Elo alone
// does not establish leaderboard status.
export function LevelBadge({ level }: { level: number }) {
  const { t } = useUI();
  const label = t("level") + " " + level;
  return (
    <div className="skillCrest" data-level={level} title={label}>
      <img
        className="levelBadge"
        width="42"
        height="42"
        src={"/icons/faceit/" + level + ".svg"}
        alt={label}
      />
    </div>
  );
}
