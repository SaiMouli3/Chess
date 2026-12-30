export const clientEvents = ["page_view", "clock_interaction", "time_search", "second_selected", "claim_started", "preview_completed", "checkout_started",
  "share", "copy_link", "card_download", "video_download", "story_view", "website_click"] as const;
export type ClientEvent = (typeof clientEvents)[number];
