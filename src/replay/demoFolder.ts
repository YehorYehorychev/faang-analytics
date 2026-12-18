import { roomPattern } from "../lobby.ts";

type Picker = (options: {
  mode: "read";
  startIn: "downloads";
}) => Promise<FileSystemDirectoryHandle>;

export function directoryPicker() {
  return (
    window as Window & { showDirectoryPicker?: Picker }
  ).showDirectoryPicker?.bind(window);
}

// Ask only for exact, completed FACEIT filenames. Never enumerate the user's
// Downloads folder, follow subdirectories, or read partially downloaded files.
export async function findDemos(
  directory: FileSystemDirectoryHandle,
  ids: string[],
  seen: Map<string, string>,
  signal: AbortSignal,
) {
  const files: { id: string; file: File }[] = [];
  for (const id of new Set(ids)) {
    if (!roomPattern.test(id)) continue;
    for (const suffix of ["-1-1.dem.zst", "-1-1.dem.gz"]) {
      signal.throwIfAborted();
      try {
        const handle = await directory.getFileHandle(id + suffix);
        const file = await handle.getFile();
        const stamp = fileStamp(file);
        if (file.size && seen.get(id) !== stamp) {
          files.push({ id, file });
        }
        break;
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "NotFoundError"))
          throw error;
      }
    }
  }
  return files;
}

export function fileStamp(file: File) {
  return file.name + "|" + file.lastModified + "|" + file.size;
}
