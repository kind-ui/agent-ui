import { useState } from "react";
import { KindAvatar, KindAvatarFallback, KindAvatarImage } from "../../../../src/react/internal/avatar.js";
import { KindButton } from "../../../../src/react/internal/button.js";
import {
  KindCollapsible,
  KindCollapsiblePanel,
  KindCollapsibleTrigger,
} from "../../../../src/react/internal/collapsible.js";
import {
  KindCommand,
  KindCommandEmpty,
  KindCommandGroup,
  KindCommandGroupLabel,
  KindCommandInput,
  KindCommandItem,
  KindCommandItemIcon,
  KindCommandItemText,
  KindCommandList,
} from "../../../../src/react/internal/command.js";
import {
  KindDialog,
  KindDialogBackdrop,
  KindDialogClose,
  KindDialogContent,
  KindDialogDescription,
  KindDialogTitle,
  KindDialogTrigger,
} from "../../../../src/react/internal/dialog.js";
import {
  KindFileInput,
  KindFileInputDropzone,
  KindFileInputItem,
  KindFileInputItemRemove,
  KindFileInputList,
  KindFileInputTrigger,
} from "../../../../src/react/internal/file-input.js";
import {
  KindMenu,
  KindMenuCheckboxItem,
  KindMenuContent,
  KindMenuGroup,
  KindMenuGroupLabel,
  KindMenuItem,
  KindMenuItemIcon,
  KindMenuItemIndicator,
  KindMenuRadioGroup,
  KindMenuRadioItem,
  KindMenuSeparator,
  KindMenuSub,
  KindMenuSubContent,
  KindMenuSubTrigger,
  KindMenuTrigger,
} from "../../../../src/react/internal/menu.js";
import {
  KindProgress,
  KindProgressIndicator,
  KindProgressLabel,
  KindProgressTrack,
  KindProgressValue,
} from "../../../../src/react/internal/progress.js";
import {
  KindScrollArea,
  KindScrollAreaContent,
  KindScrollAreaScrollbar,
  KindScrollAreaThumb,
  KindScrollAreaViewport,
} from "../../../../src/react/internal/scroll-area.js";
import {
  KindSelect,
  KindSelectContent,
  KindSelectItem,
  KindSelectItemIndicator,
  KindSelectLabel,
  KindSelectTrigger,
  KindSelectValue,
} from "../../../../src/react/internal/select.js";
import {
  KindSlider,
  KindSliderControl,
  KindSliderIndicator,
  KindSliderThumb,
  KindSliderTrack,
  KindSliderValue,
} from "../../../../src/react/internal/slider.js";
import { KindSwitch, KindSwitchThumb } from "../../../../src/react/internal/switch.js";
import { KindTabs, KindTabsList, KindTabsPanel, KindTabsTab } from "../../../../src/react/internal/tabs.js";
import { KindTimeInput } from "../../../../src/react/internal/time-input.js";
import { KindToggle } from "../../../../src/react/internal/toggle.js";
import {
  KindTokenInput,
  KindTokenInputEditor,
  KindTokenInputToken,
  KindTokenInputTokenRemove,
} from "../../../../src/react/internal/token-input.js";
import {
  KindToolbar,
  KindToolbarButton,
  KindToolbarSeparator,
} from "../../../../src/react/internal/toolbar.js";
import {
  KindTriggerMenu,
  KindTriggerMenuContent,
  KindTriggerMenuInput,
  KindTriggerMenuItem,
  KindTriggerMenuList,
} from "../../../../src/react/internal/trigger-menu.js";

const avatarSrc = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>')}`;
const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`);

function ButtonCase() {
  const [presses, setPresses] = useState(0);
  return (
    <>
      <KindButton onClick={() => setPresses((n) => n + 1)}>Save</KindButton>
      <output>Pressed {presses}</output>
    </>
  );
}

export const cases = {
  button: () => <ButtonCase />,
  collapsible: () => (
    <KindCollapsible>
      <KindCollapsibleTrigger>Details</KindCollapsibleTrigger>
      <KindCollapsiblePanel>Hidden details</KindCollapsiblePanel>
    </KindCollapsible>
  ),
  "scroll-area": () => (
    <KindScrollArea className="h-24 w-48">
      <KindScrollAreaViewport aria-label="Log" role="region">
        <KindScrollAreaContent>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </KindScrollAreaContent>
      </KindScrollAreaViewport>
      <KindScrollAreaScrollbar orientation="vertical">
        <KindScrollAreaThumb />
      </KindScrollAreaScrollbar>
    </KindScrollArea>
  ),
  toolbar: () => (
    <KindToolbar aria-label="Formatting">
      <KindToolbarButton>Undo</KindToolbarButton>
      <KindToolbarButton>Redo</KindToolbarButton>
      <KindToolbarSeparator />
      <KindToolbarButton>Copy</KindToolbarButton>
    </KindToolbar>
  ),
  "toolbar-menu": () => (
    <KindToolbar aria-label="Sharing">
      <KindMenu>
        <KindToolbarButton render={<KindMenuTrigger render={<KindButton />} />}>Share</KindToolbarButton>
        <KindMenuContent>
          <KindMenuItem value="link">Copy link</KindMenuItem>
        </KindMenuContent>
      </KindMenu>
      <KindMenu>
        <KindToolbarButton render={(props) => <KindMenuTrigger {...props} />}>Export</KindToolbarButton>
        <KindMenuContent>
          <KindMenuItem value="pdf">PDF</KindMenuItem>
        </KindMenuContent>
      </KindMenu>
    </KindToolbar>
  ),
  toggle: () => <KindToggle>Bold</KindToggle>,
  menu: () => (
    <KindMenu>
      <KindMenuTrigger>Actions</KindMenuTrigger>
      <KindMenuContent>
        <KindMenuItem value="rename">Rename</KindMenuItem>
        <KindMenuItem value="duplicate">Duplicate</KindMenuItem>
        <KindMenuSeparator />
        <KindMenuItem value="delete">Delete</KindMenuItem>
      </KindMenuContent>
    </KindMenu>
  ),
  avatar: () => (
    <KindAvatar>
      <KindAvatarImage alt="Ada Lovelace" src={avatarSrc} />
      <KindAvatarFallback>AL</KindAvatarFallback>
    </KindAvatar>
  ),
  "token-input": () => (
    <KindTokenInput
      defaultValue={["Explain ", { type: "file", value: "src/a.ts", label: "a.ts" }]}
      renderToken={(token) => (
        <KindTokenInputToken>
          {token.label}
          <KindTokenInputTokenRemove>×</KindTokenInputTokenRemove>
        </KindTokenInputToken>
      )}
      tokenDeletion="whole"
    >
      <KindTokenInputEditor aria-label="Prompt" />
    </KindTokenInput>
  ),
  "trigger-menu": () => (
    <KindTriggerMenu triggers={[{ char: "@" }]}>
      <KindTriggerMenuInput aria-label="Message" />
      <KindTriggerMenuContent>
        <KindTriggerMenuList>
          <KindTriggerMenuItem label="Hollis Grant" value="hollis">
            Hollis Grant
          </KindTriggerMenuItem>
          <KindTriggerMenuItem label="Inès Moreau" value="ines">
            Inès Moreau
          </KindTriggerMenuItem>
        </KindTriggerMenuList>
      </KindTriggerMenuContent>
    </KindTriggerMenu>
  ),
  "file-input": () => (
    <KindFileInput multiple>
      <KindFileInputDropzone>
        <p>Drop files here</p>
        <KindFileInputTrigger>Attach files</KindFileInputTrigger>
      </KindFileInputDropzone>
      <KindFileInputList aria-label="Files">
        <KindFileInputItem>
          {({ file }) => (
            <>
              <span>{file.name}</span>
              <KindFileInputItemRemove>×</KindFileInputItemRemove>
            </>
          )}
        </KindFileInputItem>
      </KindFileInputList>
    </KindFileInput>
  ),
  progress: () => (
    <KindProgress value={40}>
      <KindProgressLabel>Uploading</KindProgressLabel>
      <KindProgressValue />
      <KindProgressTrack>
        <KindProgressIndicator />
      </KindProgressTrack>
    </KindProgress>
  ),
  command: () => (
    <KindCommand>
      <KindCommandInput aria-label="Search commands" placeholder="Search" />
      <KindCommandEmpty>No commands found</KindCommandEmpty>
      <KindCommandList>
        <KindCommandGroup>
          <KindCommandGroupLabel>Files</KindCommandGroupLabel>
          <KindCommandItem value="new-file">
            <KindCommandItemIcon>+</KindCommandItemIcon>
            <KindCommandItemText>New file</KindCommandItemText>
          </KindCommandItem>
          <KindCommandItem value="open-recent">
            <KindCommandItemText>Open recent</KindCommandItemText>
          </KindCommandItem>
          <KindCommandItem value="rename">
            <KindCommandItemText>Rename</KindCommandItemText>
          </KindCommandItem>
        </KindCommandGroup>
      </KindCommandList>
    </KindCommand>
  ),
  slider: () => (
    <KindSlider defaultValue={40}>
      <KindSliderValue />
      <KindSliderControl>
        <KindSliderTrack>
          <KindSliderIndicator />
          <KindSliderThumb aria-label="Volume" />
        </KindSliderTrack>
      </KindSliderControl>
    </KindSlider>
  ),
  switch: () => (
    <KindSwitch aria-label="Notifications">
      <KindSwitchThumb />
    </KindSwitch>
  ),
  "menu-data": () => (
    <KindMenu>
      <KindMenuTrigger>Settings</KindMenuTrigger>
      <KindMenuContent>
        <KindMenuGroup>
          <KindMenuGroupLabel>View</KindMenuGroupLabel>
          <KindMenuItem value="archive">
            <KindMenuItemIcon>▣</KindMenuItemIcon>
            <span data-menu-text>
              <span>Archive</span>
              <span data-menu-description>Hide it from the list</span>
            </span>
          </KindMenuItem>
          <KindMenuCheckboxItem value="wrap">
            <KindMenuItemIndicator keepMounted>✓</KindMenuItemIndicator>
            Word wrap
          </KindMenuCheckboxItem>
        </KindMenuGroup>
        <KindMenuSeparator />
        <KindMenuRadioGroup defaultValue="comfortable">
          <KindMenuGroupLabel>Density</KindMenuGroupLabel>
          <KindMenuRadioItem value="compact">
            <KindMenuItemIndicator keepMounted>•</KindMenuItemIndicator>
            Compact
          </KindMenuRadioItem>
          <KindMenuRadioItem value="comfortable">
            <KindMenuItemIndicator keepMounted>•</KindMenuItemIndicator>
            Comfortable
          </KindMenuRadioItem>
        </KindMenuRadioGroup>
        <KindMenuSeparator />
        <KindMenuSub>
          <KindMenuSubTrigger>Move to</KindMenuSubTrigger>
          <KindMenuSubContent>
            <KindMenuItem value="inbox">Inbox</KindMenuItem>
          </KindMenuSubContent>
        </KindMenuSub>
        <KindMenuItem value="delete" destructive>
          Delete
        </KindMenuItem>
      </KindMenuContent>
    </KindMenu>
  ),
  tabs: () => (
    <KindTabs defaultValue="preview">
      <KindTabsList aria-label="View">
        <KindTabsTab value="preview">Preview</KindTabsTab>
        <KindTabsTab value="source">Source</KindTabsTab>
        <KindTabsTab value="history">History</KindTabsTab>
      </KindTabsList>
      <KindTabsPanel value="preview">The rendered page.</KindTabsPanel>
      <KindTabsPanel value="source">The markup behind it.</KindTabsPanel>
      <KindTabsPanel value="history">Three earlier versions.</KindTabsPanel>
    </KindTabs>
  ),
  select: () => (
    <div className="flex flex-col items-start gap-1.5">
      <KindSelect placeholder="Choose a role">
        <KindSelectLabel>Role</KindSelectLabel>
        <KindSelectTrigger>
          <KindSelectValue />
        </KindSelectTrigger>
        <KindSelectContent>
          {["Viewer", "Editor", "Owner"].map((role) => (
            <KindSelectItem key={role} value={role.toLowerCase()}>
              {role}
              <KindSelectItemIndicator>✓</KindSelectItemIndicator>
            </KindSelectItem>
          ))}
        </KindSelectContent>
      </KindSelect>
    </div>
  ),
  dialog: () => (
    <KindDialog>
      <KindDialogTrigger>Rename chat</KindDialogTrigger>
      <KindDialogBackdrop />
      <KindDialogContent>
        <KindDialogTitle>Rename chat</KindDialogTitle>
        <KindDialogDescription>The new name shows in the sidebar.</KindDialogDescription>
        <KindDialogClose>Done</KindDialogClose>
      </KindDialogContent>
    </KindDialog>
  ),
  "time-input": () => <KindTimeInput aria-label="Meeting time" hourCycle={24} locale="en-US" />,
};
