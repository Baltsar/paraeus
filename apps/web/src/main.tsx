import { cloudBuild } from "./build";

const startApp = (): Promise<void> => import("./mount").then((app) => app.mount());

// Online, the app mounts only on boot.js's explicit "app". If boot.js never ran, the
// door stays: mounting without it would land in demo-only mode, whose home route
// reloads "/" and would loop.
const boot = document.documentElement.dataset.boot;
if (!cloudBuild || boot === "app") void startApp();
// The door's motion is its own small file, so a visitor never downloads the app for it.
else if (boot === "door") void import("./door/door").then((door) => door.startDoor(startApp));
