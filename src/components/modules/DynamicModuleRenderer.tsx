/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Dynamic Custom Module Sandbox Renderer (MOD-14+)
 * Safely executes Super Admin registered custom code or ZIP module packages
 * equally across permitted roles and schools inside an isolated iframe.
 */

import React, { useMemo, useState } from 'react';
import { ModuleMetadata, SchoolTenant, UserSession } from '../../core/types';
import { ModuleRegistryEngine } from '../../core/module-registry';
import { Code2, FileArchive, RefreshCw, ShieldCheck } from 'lucide-react';

interface DynamicModuleRendererProps {
  module: ModuleMetadata;
  activeTenant: SchoolTenant;
  userSession: UserSession;
}

export const DynamicModuleRenderer: React.FC<DynamicModuleRendererProps> = ({
  module,
  activeTenant,
  userSession,
}) => {
  const [reloadNonce, setReloadNonce] = useState(0);

  const srcDoc = useMemo(() => {
    const baseHtml =
      module.runtimeCode ||
      ModuleRegistryEngine.assembleRunnableHtml({
        runtimeMode: module.runtimeMode === 'zip' ? 'zip' : 'code',
        runtimeCode: module.runtimeCode,
        zipFiles: module.zipFiles,
        zipEntryFile: module.zipEntryFile,
        title: module.displayName || module.currentName,
      });

    // Inject safe read-only M2 context globals (tenant name, role, module metadata) without secrets
    const contextScript = `<script>
      window.M2_CONTEXT = ${JSON.stringify({
        moduleId: module.id,
        moduleName: module.displayName || module.currentName,
        schoolId: activeTenant.id,
        schoolName: activeTenant.name,
        schoolCode: activeTenant.code,
        userRole: userSession.role,
        userFullName: userSession.fullName,
      })};
    </script>`;

    if (baseHtml.includes('<head>')) {
      return baseHtml.replace('<head>', `<head>${contextScript}`);
    }
    return `${contextScript}${baseHtml}`;
  }, [module, activeTenant.id, activeTenant.name, activeTenant.code, userSession.role, userSession.fullName]);

  const isZip = module.runtimeMode === 'zip';

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-xl p-4 border-2 border-slate-700/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2 text-xs text-slate-300">
          <span className="font-semibold text-white truncate">
            {module.displayName || module.currentName}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-emerald-300 truncate">{activeTenant.name}</span>
        </div>

        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border-2 border-slate-600/80 text-slate-200 text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reload</span>
        </button>
      </div>

      <div className="rounded-xl overflow-hidden border-2 border-slate-700/80 bg-[#020617] shadow-[0_14px_40px_rgba(0,0,0,0.75)]">
        <iframe
          key={`${module.id}:${reloadNonce}`}
          title={module.displayName || module.currentName}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="w-full h-[540px] sm:h-[620px] border-0 bg-[#020617]"
        />
      </div>
    </div>
  );
};
