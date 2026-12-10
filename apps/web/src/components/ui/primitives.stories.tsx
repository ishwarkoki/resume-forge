import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./badge.tsx";
import { Button } from "./button.tsx";
import { Card, CardTitle } from "./card.tsx";
import { Input, Textarea } from "./input.tsx";
import { FieldError, FieldHint, Label } from "./label.tsx";
import { Skeleton } from "./skeleton.tsx";
import { StatusLine } from "./status-line.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.tsx";

const meta = {
  title: "UI/Button",
  component: Button,
  args: { children: "Download PDF", variant: "primary", size: "md" },
  argTypes: {
    variant: { control: "select", options: ["primary", "secondary", "ghost", "danger"] },
    size: { control: "select", options: ["sm", "md", "lg", "icon"] },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: "secondary" } };
export const Ghost: Story = { args: { variant: "ghost" } };
export const Danger: Story = { args: { variant: "danger", children: "Clear everything" } };
export const Disabled: Story = { args: { disabled: true } };

export const Fields: StoryObj = {
  render: () => (
    <div className="w-80 space-y-4">
      <div>
        <Label htmlFor="s-name">Full name</Label>
        <Input id="s-name" className="mt-1" defaultValue="Ada Lovelace" />
        <FieldHint>Shown as the resume title.</FieldHint>
      </div>
      <div>
        <Label htmlFor="s-key">API key</Label>
        <Input id="s-key" className="mt-1" aria-invalid="true" defaultValue="abc" />
        <FieldError>That key looks too short.</FieldError>
      </div>
      <div>
        <Label htmlFor="s-text">Summary</Label>
        <Textarea
          id="s-text"
          className="mt-1"
          defaultValue="Engineer who builds reliable data pipelines."
        />
      </div>
    </div>
  ),
};

export const Surfaces: StoryObj = {
  render: () => (
    <div className="w-96 space-y-4">
      <Card className="space-y-3">
        <CardTitle>ATS keyword coverage</CardTitle>
        <div className="flex gap-2">
          <Badge tone="success">Python</Badge>
          <Badge tone="danger">Spark</Badge>
          <Badge tone="accent">Airflow</Badge>
          <Badge>Neutral</Badge>
        </div>
      </Card>
      <Card className="space-y-2">
        <StatusLine message="OCR page 2/4" busy />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-full" />
      </Card>
    </div>
  ),
};

export const TabsDemo: StoryObj = {
  render: () => (
    <Tabs defaultValue="resume" className="w-80">
      <TabsList>
        <TabsTrigger value="resume">Resume</TabsTrigger>
        <TabsTrigger value="cover">Cover letter</TabsTrigger>
      </TabsList>
      <TabsContent value="resume" className="mt-3 text-sm">
        Resume form
      </TabsContent>
      <TabsContent value="cover" className="mt-3 text-sm">
        Cover letter form
      </TabsContent>
    </Tabs>
  ),
};
