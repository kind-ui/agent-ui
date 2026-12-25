"use client";
import { Toaster, toast } from "@/components/ui/toaster";

const link = "https://example.com/chats/billing-export-retries";

export default function ToasterExample() {
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => toast.success("Link copied"),
      () => toast.error("Couldn't copy the link"),
    );
  const archive = () =>
    toast("Chat archived", {
      action: { label: "Undo", onAction: () => void toast.success("Chat restored") },
    });

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" data-kind-button="secondary" onClick={copy}>
          Copy link
        </button>
        <button type="button" data-kind-button="secondary" onClick={archive}>
          Archive chat
        </button>
        <button
          type="button"
          data-kind-button="secondary"
          onClick={() => toast("Billing export finished", { description: "A run in another chat is done." })}
        >
          Finish a background run
        </button>
      </div>
      <Toaster />
    </>
  );
}
