
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  UserRound,
  Mail,
  Building2,
  BriefcaseBusiness,
  ShieldCheck,
  Pencil,
  Save,
  X,
  LockKeyhole,
  CheckCircle2,
  Phone,
} from "lucide-react";

const STORAGE_KEY = "dq-platform-profile";

const initialProfile = {
  name: "",
  email: "",
  role: "Data Analyst",
  organization: "",
  department: "",
  phone: "",
  bio: "",
};

function readProfile() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved
      ? { ...initialProfile, ...JSON.parse(saved) }
      : { ...initialProfile };
  } catch {
    return { ...initialProfile };
  }
}

export default function Profile() {
  const [profile, setProfile] = useState({ ...initialProfile });
  const [form, setForm] = useState({ ...initialProfile });
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });

  useEffect(() => {
    const saved = readProfile();
    setProfile(saved);
    setForm(saved);
  }, []);

  const showMessage = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const updateField = (e) => {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const saveProfile = (e) => {
    e.preventDefault();

    const cleanedForm = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role.trim(),
      organization: form.organization.trim(),
      department: form.department.trim(),
      phone: form.phone.trim(),
      bio: form.bio.trim(),
    };

    if (!cleanedForm.name || !cleanedForm.email) {
      showMessage("Full name and email address are required.", "error");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanedForm.email)) {
      showMessage("Please enter a valid email address.", "error");
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanedForm));
      setProfile(cleanedForm);
      setForm(cleanedForm);
      setEditing(false);
      showMessage("Your profile has been saved successfully.");
    } catch {
      showMessage(
        "Unable to save your profile. Check your browser storage settings.",
        "error"
      );
    }
  };

  const startEditing = () => {
    setForm({ ...profile });
    setEditing(true);
    setMessage("");
  };

  const cancelEditing = () => {
    setForm({ ...profile });
    setEditing(false);
    setMessage("");
  };

  const changePassword = (e) => {
    e.preventDefault();

    if (
      !passwords.current ||
      !passwords.next ||
      !passwords.confirm
    ) {
      showMessage("Please complete all password fields.", "error");
      return;
    }

    if (passwords.next.length < 8) {
      showMessage(
        "Your new password must contain at least 8 characters.",
        "error"
      );
      return;
    }

    if (passwords.next !== passwords.confirm) {
      showMessage("The new passwords do not match.", "error");
      return;
    }

    showMessage(
      "Password validation passed, but no password was changed. A secure backend is required for real password changes.",
      "error"
    );

    setPasswords({ current: "", next: "", confirm: "" });
  };

  const initials = (profile.name || "User")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

  const fields = [
    {
      name: "name",
      label: "Full name",
      icon: UserRound,
      required: true,
    },
    {
      name: "email",
      label: "Email address",
      icon: Mail,
      type: "email",
      required: true,
    },
    {
      name: "role",
      label: "Job title / role",
      icon: BriefcaseBusiness,
    },
    {
      name: "organization",
      label: "Organization / hospital",
      icon: Building2,
    },
    {
      name: "department",
      label: "Department",
      icon: Building2,
    },
    {
      name: "phone",
      label: "Phone number",
      icon: Phone,
      type: "tel",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="mt-6">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
            Account management
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            My Profile
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage your identity and professional information.
          </p>
        </div>

        {message && (
          <div
            role="status"
            className={`mt-5 flex items-start gap-2 rounded-xl border p-4 text-sm ${
              messageType === "error"
                ? "border-red-100 bg-red-50 text-red-700"
                : "border-emerald-100 bg-emerald-50 text-emerald-700"
            }`}
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <span className="flex-1">{message}</span>
            <button
              type="button"
              onClick={() => setMessage("")}
              aria-label="Dismiss message"
            >
              <X size={17} />
            </button>
          </div>
        )}

        <div className="mt-7 grid gap-6 lg:grid-cols-[300px_1fr]">
          <aside className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-500 text-3xl font-bold text-white ring-4 ring-blue-50">
                  {initials}
                </div>

                <h2 className="mt-4 break-words text-xl font-bold text-slate-900">
                  {profile.name || "Your Name"}
                </h2>

                <p className="mt-1 break-all text-sm text-slate-500">
                  {profile.email || "Add your email address"}
                </p>

                <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Local profile
                </span>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Professional details
                </p>
                <p className="mt-3 text-sm font-medium text-slate-800">
                  {profile.role || "Role not added"}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {profile.organization || "Organization not added"}
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
              <ShieldCheck className="text-blue-600" size={25} />
              <h3 className="mt-3 font-semibold text-slate-900">
                Account security
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Protect account details and avoid entering real patient
                information into this demo profile.
              </p>

              <button
                type="button"
                onClick={() => {
                  setPasswordOpen((open) => !open);
                  setMessage("");
                }}
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900"
              >
                <LockKeyhole size={16} />
                {passwordOpen ? "Hide password form" : "Change password"}
              </button>
            </section>
          </aside>

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Personal information
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Keep your account details up to date.
                  </p>
                </div>

                {!editing && (
                  <button
                    type="button"
                    onClick={startEditing}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil size={16} />
                    Edit profile
                  </button>
                )}
              </div>

              <form onSubmit={saveProfile}>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  {fields.map(
                    ({ name, label, icon: Icon, required, type }) => (
                      <div key={name}>
                        <label
                          htmlFor={name}
                          className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                        >
                          <Icon size={16} className="text-slate-400" />
                          {label}
                          {required && (
                            <span className="text-red-500">*</span>
                          )}
                        </label>

                        <input
                          id={name}
                          name={name}
                          type={type || "text"}
                          value={form[name] ?? ""}
                          onChange={updateField}
                          disabled={!editing}
                          required={required}
                          maxLength={120}
                          autoComplete={
                            name === "email"
                              ? "email"
                              : name === "name"
                                ? "name"
                                : name === "phone"
                                  ? "tel"
                                  : "off"
                          }
                          className={inputClass}
                          placeholder={`Enter ${label.toLowerCase()}`}
                        />
                      </div>
                    )
                  )}
                </div>

                <div className="mt-5">
                  <label
                    htmlFor="bio"
                    className="text-sm font-semibold text-slate-700"
                  >
                    About me
                  </label>
                  <textarea
                    id="bio"
                    name="bio"
                    rows={4}
                    maxLength={500}
                    value={form.bio}
                    onChange={updateField}
                    disabled={!editing}
                    placeholder="Write a short professional introduction..."
                    className={inputClass}
                  />
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {form.bio.length}/500 characters
                  </p>
                </div>

                {editing && (
                  <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
                    <button
                      type="button"
                      onClick={cancelEditing}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <X size={16} />
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                    >
                      <Save size={16} />
                      Save changes
                    </button>
                  </div>
                )}
              </form>
            </section>

            {passwordOpen && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                <h2 className="text-lg font-bold text-slate-900">
                  Change password
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  This demo checks the form only. A secure backend is
                  required to verify and change a real account password.
                </p>

                <form
                  onSubmit={changePassword}
                  className="mt-5 space-y-4"
                >
                  {[
                    ["current", "Current password"],
                    ["next", "New password"],
                    ["confirm", "Confirm new password"],
                  ].map(([name, label]) => (
                    <div key={name}>
                      <label
                        htmlFor={`password-${name}`}
                        className="text-sm font-semibold text-slate-700"
                      >
                        {label}
                      </label>
                      <input
                        id={`password-${name}`}
                        type="password"
                        autoComplete="off"
                        value={passwords[name]}
                        onChange={(e) =>
                          setPasswords((previous) => ({
                            ...previous,
                            [name]: e.target.value,
                          }))
                        }
                        className={inputClass}
                        required
                      />
                    </div>
                  ))}

                  <button
                    type="submit"
                    className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Validate password form
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>

        <p className="mt-7 text-center text-xs text-slate-400">
          Profile information is stored locally in this browser for the demo.
        </p>
      </div>
    </div>
  );
}
