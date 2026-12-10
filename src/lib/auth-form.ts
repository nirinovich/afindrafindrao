export interface AuthFormOptions {
  formId: string;
  submitId: string;
  errorId: string;
  /** Les champs e-mail et mot de passe utilisent les ids "email" et "password" sur les deux pages. */
  endpoint: string;
  fallbackError: string;
}

/**
 * Logique partagée des formulaires connexion et inscription :
 * envoi JSON, états désactivé/erreur annoncée, redirection vers le tableau de bord.
 */
export function bindAuthForm(opts: AuthFormOptions): void {
  const form = document.getElementById(opts.formId) as HTMLFormElement | null;
  const errorEl = document.getElementById(opts.errorId);
  const submitBtn = document.getElementById(opts.submitId) as HTMLButtonElement | null;
  const emailInput = document.getElementById("email") as HTMLInputElement | null;
  const passwordInput = document.getElementById("password") as HTMLInputElement | null;

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (errorEl) errorEl.classList.add("hidden");
    emailInput?.removeAttribute("aria-invalid");
    passwordInput?.removeAttribute("aria-invalid");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute("aria-busy", "true");
    }
    try {
      const formData = new FormData(form);
      const res = await fetch(opts.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (res.ok && data.success) {
        window.location.href = "/dashboard";
        return;
      }
      if (errorEl) {
        errorEl.textContent = data.error || opts.fallbackError;
        errorEl.classList.remove("hidden");
      }
      emailInput?.setAttribute("aria-invalid", "true");
      passwordInput?.setAttribute("aria-invalid", "true");
    } catch {
      if (errorEl) {
        errorEl.textContent = "Erreur de connexion. Veuillez réessayer.";
        errorEl.classList.remove("hidden");
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.removeAttribute("aria-busy");
      }
    }
  });
}
