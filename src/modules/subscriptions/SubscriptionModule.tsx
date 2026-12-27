/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-30: Universal Annual Subscription Module
 * Strictly accessible to Super Admin and School Admin ONLY.
 */

import React from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { SuperAdminSubscriptionConsole } from './SuperAdminSubscriptionConsole';
import { SchoolAdminSubscriptionView } from './SchoolAdminSubscriptionView';

export const SubscriptionModule: React.FC = () => {
  const { userSession } = useM2Core();

  if (userSession?.role === 'super_admin') {
    return <SuperAdminSubscriptionConsole />;
  }

  if (userSession?.role === 'school_admin') {
    return <SchoolAdminSubscriptionView />;
  }

  return (
    <div className="p-6 rounded-xl bg-slate-900/70 border border-slate-800 text-sm text-slate-300">
      Annual subscription management is restricted to Super Admin and School Admin accounts.
    </div>
  );
};
