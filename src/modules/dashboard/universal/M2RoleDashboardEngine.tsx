/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2RoleDashboardEngine
 * Unified shell & structural layout engine shared by ALL M2 Schools role dashboards.
 * Skin switching updates ONLY colors, gradients, and visual accents — NEVER layout,
 * hierarchy, permissions, or module availability.
 */

import React from 'react';
import { UserRole } from '../../../core/types';
import { getRoleSkinTheme, RoleSkinTheme } from '../../../core/theme-skins';
import {
  M2RoleNavLink,
  M2RoleNavigation,
  getSkinVisualTokens,
} from './M2DashboardPrimitives';

interface M2RoleDashboardEngineProps {
  role: UserRole;
  testId?: string;
  navigationLinks?: M2RoleNavLink[];
  children: React.ReactNode;
}

export const M2RoleDashboardEngine: React.FC<M2RoleDashboardEngineProps> = ({
  role,
  testId,
  navigationLinks,
  children,
}) => {
  const roleSkin: RoleSkinTheme = getRoleSkinTheme(role);
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <div
      data-testid={testId || `m2-role-dashboard-${role}`}
      data-dashboard-role={role}
      data-skin-color={roleSkin.color}
      className={`w-full space-y-5 sm:space-y-6 transition-colors duration-300 ${roleSkin.rootClass}`}
    >
      {children}

      {navigationLinks && navigationLinks.length > 0 && (
        <footer className={`pt-3 border-t ${tokens.divider}`}>
          <M2RoleNavigation
            title={`${roleSkin.roleBadge.label} Navigation`}
            links={navigationLinks}
            roleSkin={roleSkin}
          />
        </footer>
      )}
    </div>
  );
};
