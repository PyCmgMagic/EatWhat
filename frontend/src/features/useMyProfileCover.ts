import { useQuery } from "@tanstack/react-query";
import { useApp } from "../app/state";
import { isDemo } from "../app/runtime";
import { coverFood, mediaUrl, profileCover, type Food } from "../api/models";
import { stageCode } from "../api/food-display";
import { demoDishes, visualFor } from "../mobile/catalog";
import { useFoodPhoto } from "./media";

export function useMyProfileCover(enabled: boolean) {
  const { api, user, session } = useApp();
  const dish = demoDishes[(user?.id ?? 0) % demoDishes.length];
  // 自己的公开资料和主页统计共用一份缓存；后端 v2 在这里直接给出实际展示的封面。
  const profile = useQuery({
    queryKey: ["user", user?.id],
    queryFn: () => api.otherUser(user!.id!),
    enabled: enabled && !!user?.id,
  });
  const served = profileCover(profile.data);
  const resolving = enabled && !!user?.id && profile.isPending;
  // 刚换过封面时资料还没刷新，先按本地选定的菜显示，避免闪回旧封面。
  const selectedId = user?.coverFoodId ?? served?.foodId ?? undefined;
  const selected = useQuery({
    queryKey: ["foods", "my-cover", user?.id, selectedId],
    queryFn: () => api.myFoods(1, selectedId),
    enabled: enabled && !resolving && !!selectedId,
  });
  const selectedFood = selected.data?.items?.find(
    (food) => food.id === selectedId && food.pictureUrl?.[0],
  );
  // 后端给了封面时它已经替我们挑过「最近发布」的那道，只有旧后端才需要自己找。
  // 选定的菜仍要等它加载完，拿到底色和裁剪；找不到（比如已删除）再用后端给的封面。
  const servedFood = served ? coverFood(served, undefined) : undefined;
  const waitingForSelected = !!selectedId && selected.isPending;
  const needsDefault =
    !served && !resolving && !waitingForSelected && !selectedFood;
  const uploads = useQuery({
    queryKey: ["foods", "mine", 1],
    queryFn: () => api.myFoods(1),
    enabled: enabled && needsDefault,
  });
  const fallback: Food = {
    name: dish.name,
    pictureUrl: [`/prototype/assets/dishes/${dish.asset}.svg`],
    stageColor: stageCode(dish.stage),
  };
  const food =
    selectedFood ??
    servedFood ??
    uploads.data?.items?.find((item) => item.pictureUrl?.[0]) ??
    fallback;
  const photo = useFoodPhoto(mediaUrl(food.pictureUrl?.[0]));
  const cover = photo.unavailable ? fallback : food;
  const pending =
    !!session &&
    (!user?.id ||
      (enabled &&
        (resolving ||
          waitingForSelected ||
          (needsDefault && uploads.isPending))));
  return {
    cover,
    illustration: cover === fallback,
    src: mediaUrl(cover.pictureUrl?.[0]),
    onImageError: photo.onError,
    visual: pending
      ? {
          stage: "#E8E1D8",
          on: "#231C18",
          ghost: "rgba(35,28,24,0.08)",
          stageTone: "light",
        }
      : visualFor(cover, isDemo),
    uploadCount: uploads.data?.totalItems,
    pending,
  };
}
