"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
}

export function ConfirmActionDialog({
  open,
  options,
  onResolve,
}: {
  open: boolean;
  options: ConfirmOptions | null;
  onResolve: (confirmed: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onResolve(false)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#f6e7ba]/60 text-[#42144f] dark:bg-[#d8a83e]/20 dark:text-[#f6e7ba]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle>{options?.title || "Confirm Administrative Action"}</DialogTitle>
          <DialogDescription>{options?.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onResolve(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={options?.destructive ? "danger" : "gold"}
            onClick={() => onResolve(true)}
          >
            {options?.confirmLabel || "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
