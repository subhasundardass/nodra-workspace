/**
 * User DocType Controller
 *
 * Handles user-specific business logic including:
 * - Password hashing
 * - Full name generation
 * - API key management
 */

import { Document } from "../../../src/core/document/document.js";
import { ValidationError } from "../../../src/core/errors.js";
import {
  hashPassword,
  validatePasswordStrength,
} from "../../../src/auth/password.js";

/** Recognize encoded Argon2 hashes so an existing hash is never hashed again. */
function isArgon2Hash(value: string): boolean {
  return /^\$argon2(?:id|i|d)\$/.test(value);
}

export class User extends Document {
  email!: string;
  first_name!: string;
  last_name?: string;
  full_name?: string;
  enabled!: boolean;
  password?: string;
  user_type!: string;

  /**
   * Before validate: generate full name from first and last name
   */
  override async beforeValidate(): Promise<void> {
    const firstName = (this.get("first_name") ?? this.first_name) as string;
    const lastName = (this.get("last_name") ?? this.last_name) as
      string | undefined;

    if (firstName) {
      const fullName = lastName ? `${firstName} ${lastName}` : firstName;
      this.set("full_name", fullName);
    }
  }

  /**
   * Validate email and any supplied plain-text password.
   */
  override async validate(): Promise<void> {
    const email = (this.get("email") ?? this.email) as string;
    const password = (this.get("password") ?? this.password) as
      string | undefined;

    if (email && !this.isValidEmail(email)) {
      throw new ValidationError("Invalid email format");
    }

    if (this.isNew() && !password) {
      throw new ValidationError("Password is required for new users");
    }

    // Do not validate an already encoded hash as if it were a user password.
    if (password && !isArgon2Hash(password)) {
      const validation = validatePasswordStrength(password);
      if (!validation.valid) {
        throw new ValidationError(validation.message ?? "Invalid password");
      }
    }
  }

  /**
   * Persistence safety boundary: never save a plain-text password.
   *
   * Do not depend on dirty tracking here. A password may be supplied by an
   * update path whose previous value was omitted from the loaded document.
   * Existing Argon2 hashes are preserved and never hashed a second time.
   */
  override async beforeSave(): Promise<void> {
    const password = (this.get("password") ?? this.password) as
      string | undefined;

    if (password && !isArgon2Hash(password)) {
      this.set("password", await hashPassword(password));
    }
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
    return emailRegex.test(email);
  }
}
