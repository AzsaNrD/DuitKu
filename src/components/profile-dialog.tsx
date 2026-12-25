"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile } from "@/actions/profile";
import { actionToast } from "@/lib/action-toast";
import { formatDate } from "@/lib/format";
import { profileSchema, type ProfileInput } from "@/lib/zod-schemas";
import type { Profile } from "@/db/queries";

export function ProfileDialog({
  profile,
  onClose,
}: {
  profile: Profile;
  onClose: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: profile.name ?? "" },
  });

  function onSubmit(data: ProfileInput) {
    onClose();
    actionToast(updateProfile(data), {
      loading: "Menyimpan profil...",
      success: "Profil diperbarui",
    });
  }

  const details = [
    { label: "Email", value: profile.email },
    { label: "Masuk lewat", value: profile.loginMethods.join(", ") },
    { label: "Bergabung", value: formatDate(profile.joined) },
  ];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Profil</DialogTitle>
          <DialogDescription>
            Nama ini dipakai untuk menyapamu di Dashboard.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="min-w-0 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="profile-name">Nama</Label>
            <Input
              id="profile-name"
              autoComplete="name"
              aria-invalid={!!errors.name}
              {...register("name")}
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
            )}
          </div>
          <dl className="space-y-2.5">
            {details.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-6">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <DialogFooter className="flex-row *:flex-1 sm:*:flex-none">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!isDirty}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
