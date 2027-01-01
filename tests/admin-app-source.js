"use strict";
const fs=require("fs");
const path=require("path");
const templateFiles=["admin/templates/overview.js","admin/templates/users.js","admin/templates/packages.js","admin/templates/promos.js","admin/templates/announcements.js","admin/templates/features.js","admin/templates/codes.js","admin/templates/more.js"];
const files=["admin/settings-service.js","admin/core.js","admin/overview.js","admin/announcements.js","admin/more.js","admin/packages.js","admin/users.js","admin/auth-events.js","admin/users-events.js","admin/mfa.js","admin/announcements-events.js","admin/packages-events.js","admin/actions.js","admin/lazy.js","admin/design.js","admin/rebuild.js","admin.js"];
const controlFiles=["admin/control-core.js","admin/control-overview-users.js","admin/control-packages.js","admin/control-promos-codes.js","admin/control-more-features.js","admin/control-announcements.js","admin/control-load-events.js"];
function read(root){return fs.readFileSync(path.join(root||".","shared/helpers.js"),"utf8")+"\n"+files.map(f=>fs.readFileSync(path.join(root||".",f),"utf8").replace(/^"use strict";/,"")).join("\n");}
function readControl(root){return controlFiles.map(f=>fs.readFileSync(path.join(root||".",f),"utf8").replace(/^"use strict";/,"")).join("\n");}
function readTemplates(root){return templateFiles.map(f=>fs.readFileSync(path.join(root||".",f),"utf8")).join("\n");}
module.exports={templateFiles,files,controlFiles,read,readControl,readTemplates};
