const { withDangerousMod, withEntitlementsPlist } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Keeps two iOS build fixes in the generated ios/ folder, which `expo prebuild` recreates:
//
// 1. expo-notifications adds the push (aps-environment) entitlement. The app only schedules local
//    notifications, and free Apple developer teams cannot sign an app that has the push capability.
// 2. Xcode 27 only builds pods that target iOS 15.0 or newer, but some pods still declare older targets.

const PODFILE_MARKER = '# withIosBuildFixes: raise old pod deployment targets';
const MIN_IOS = '15.1';

const PODFILE_PATCH = `
    ${PODFILE_MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |bc|
        if bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < ${MIN_IOS}
          bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_IOS}'
        end
      end
    end
`;

function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
}

function withRaisedPodTargets(config) {
  return withDangerousMod(config, [
    'ios',
    async (c) => {
      const podfile = path.join(c.modRequest.platformProjectRoot, 'Podfile');
      if (!fs.existsSync(podfile)) return c;
      const text = fs.readFileSync(podfile, 'utf8');
      if (text.includes(PODFILE_MARKER)) return c;
      // Insert at the end of react_native_post_install(...), inside the post_install block.
      const patched = text.replace(/(react_native_post_install\([\s\S]*?\n\s*\)\n)/, `$1${PODFILE_PATCH}`);
      if (patched === text) {
        throw new Error('withIosBuildFixes: could not find react_native_post_install in the Podfile.');
      }
      fs.writeFileSync(podfile, patched);
      return c;
    },
  ]);
}

// Keep this plugin FIRST in app.json's plugins list: Expo runs mods in reverse order, and the push
// entitlement must be removed after expo-notifications has added it.
module.exports = (config) => withRaisedPodTargets(withoutPushEntitlement(config));
