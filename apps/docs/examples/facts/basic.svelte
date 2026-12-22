<script lang="ts">
  import { Facts } from "@/components/ui/svelte/facts/index.js";

  const items = [
    { label: "Weight", value: "1.24 kg", hint: "With the battery in" },
    { label: "Battery life", value: "Up to 18 hours" },
    { label: "Display", value: "13.6 in, 2560 × 1664" },
    { label: "Ports", value: "2 × Thunderbolt 4, MagSafe 3" },
    { label: "Price", value: "$1,099", hint: "Before tax" },
  ];
</script>

<Facts {items} columns={2} class="w-full max-w-2xl" />
