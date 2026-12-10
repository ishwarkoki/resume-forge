import type { Preview } from "@storybook/react-vite";
import "../src/styles/index.css";

const preview: Preview = {
  parameters: { layout: "centered", controls: { expanded: true } },
  globalTypes: {
    theme: { toolbar: { title: "Theme", items: ["light", "dark"], dynamicTitle: true } },
  },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, ctx) => {
      document.documentElement.classList.toggle("dark", ctx.globals["theme"] === "dark");
      return Story();
    },
  ],
};
export default preview;
