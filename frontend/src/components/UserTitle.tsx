import { parseTitleRarity, titleRarityNames } from "../api/growth";
import "../features/user-level.css";

/** 当前佩戴的称号，按稀有度画成一张「饭票」；没有称号时什么也不显示。 */
export function UserTitle({
  title,
  rarity,
}: {
  title?: string | null;
  rarity?: string | null;
}) {
  if (!title) return null;
  const level = parseTitleRarity(rarity);
  if (!level) return <span className="user-title-badge">{title}</span>;
  return (
    <span
      className={`user-title-badge is-${level.toLowerCase()}`}
      data-rarity={level}
      data-rarity-label={titleRarityNames[level]}
      title={`${titleRarityNames[level]}称号`}
    >
      {title}
    </span>
  );
}
