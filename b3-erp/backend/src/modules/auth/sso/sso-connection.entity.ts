import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export type SsoProvider = 'google' | 'azure' | 'okta' | 'oidc';

/**
 * A company's OpenID Connect sign-in. Users whose email domain is listed sign
 * in through the identity provider; their account must already exist in the
 * company. The client secret is sealed and never returned by the API.
 */
@Entity('auth_sso_connections')
@Unique('UQ_auth_sso_connections_company', ['companyId'])
export class SsoConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  @Column({ default: false })
  enabled: boolean;

  @Column({ type: 'varchar', length: 20, default: 'oidc' })
  provider: SsoProvider;

  /** OIDC issuer, e.g. https://accounts.google.com or https://login.microsoftonline.com/<tenant>/v2.0 */
  @Column({ type: 'varchar', length: 500, nullable: true })
  issuer: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  clientId: string | null;

  @Column({ type: 'text', nullable: true })
  clientSecretSealed: string | null;

  /** Lower-case email domains that sign in here (each claimed by one company only). */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  allowedDomains: string[];

  /** Users of these domains must use SSO: password sign-in is refused (system admins excepted). */
  @Column({ default: false })
  requireSso: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
