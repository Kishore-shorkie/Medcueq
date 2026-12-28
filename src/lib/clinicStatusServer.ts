export interface ServerClinicStatus {
  clinicName: string;
  clinicLocation: string;
  clinicTagline: string;
  supportPhone: string;
  isOpen: boolean;
  reason: string;
  message: string;
  reopenInfo: string;
  updatedAt: string;
}

export const DEFAULT_CLINIC_SETTINGS: ServerClinicStatus = {
  clinicName: "Apollo City OPD",
  clinicLocation: "Chennai",
  clinicTagline: "Your health. Our priority.",
  supportPhone: "Extension 101",
  isOpen: true,
  reason: "Public Holiday",
  message:
    "The clinic is closed today for a scheduled holiday. Online token booking is temporarily paused.",
  reopenInfo: "Reopens tomorrow at 09:00 AM",
  updatedAt: "",
};
