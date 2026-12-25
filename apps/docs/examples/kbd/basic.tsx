import { Kbd } from "@/components/ui/kbd";

export default function KbdExample() {
  return (
    <p>
      Press <Kbd keys="mod+k" /> to search chats, or <Kbd keys="?" /> to see every shortcut.
    </p>
  );
}
