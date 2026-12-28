import { TablePageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <TablePageSkeleton rows={4} cols={5} showTabs={true} />;
}
