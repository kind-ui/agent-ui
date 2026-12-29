---
"@kind-ui/agent-ui": minor
---

File Tree takes `compactFolders`, which joins a chain of single folders into one row; `loadChildren`, which loads an empty folder's entries the first time it opens, through UI SDK Tree's own lazy loading; and `revealSelected`, which opens the folders around a new selection and scrolls it into view. Its api gains `reveal(path?, { focus })`. Change Review takes `summaryOnly`, which shows only its header line, with no Review button and no files.
