import { Config } from "@remotion/cli/config";

// The display's own files (public/reception-tv) are served to the Studio as they are,
// so a composition shows the real page and not a copy of it.
Config.setPublicDir("../public");
Config.setVideoImageFormat("jpeg");
Config.setConcurrency(4);
