import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import { DesignIcon as Icon } from "../mobile/ui";
import { DishIllustration } from "../components/DishIllustration";
import "./favorites.css";

export function FavoritesEmpty({
  pastFirstPage,
  reset,
}: {
  pastFirstPage: boolean;
  reset: () => void;
}) {
  return (
    <div className="favorites-empty" role="status">
      <div className="favorites-empty-copy">
        <h2>{pastFirstPage ? "这一页没有收藏" : "还没有收藏的菜"}</h2>
        <div className="favorites-empty-actions">
          {pastFirstPage ? (
            <button type="button" className="ew-button" onClick={reset}>
              返回第一页
            </button>
          ) : (
            <>
              <Link className="ew-button" to="/">
                去发现好吃的
                <Icon name="chevronRight" size={16} />
              </Link>
              <Link
                className="favorites-empty-secondary"
                to="/restaurants/favorites"
              >
                看看我的餐厅收藏
              </Link>
            </>
          )}
        </div>
      </div>
      <div className="favorites-empty-art" aria-hidden="true">
        <DishIllustration name="yangzhi" />
        <span>
          <Bookmark size={23} />
        </span>
      </div>
    </div>
  );
}
