// // ===================================================================
// // DIRECT CUT STONE — MAIN CUSTOM SCRIPT (FINAL UPDATED)
// // ===================================================================

// // -----------------------------------------------------
// // 1️⃣ FORM EVENTS
// // -----------------------------------------------------
// frappe.ui.form.on("Direct Cut Stone", {
//     refresh(frm) {

//         // Fix Show Stones button styling + binding
//         setTimeout(() => {
//             const btn = $('button:contains("Show Stones")');
//             btn.addClass('baps-orange');
//             btn.off("click").on("click", () => fetch_and_show_stones(frm));
//         }, 300);

//         // Hide Amend when cancelled
//         if (frm.doc.docstatus === 2) {
//             setTimeout(() => {
//                 $('button[data-label="Amend"]').hide();
//             }, 300);
//         }
//     },

//     onload(frm) {

//         // Auto Ordered By
//         if (!frm.doc.ordered_by) {
//             frm.set_value("ordered_by", frappe.session.user_fullname || frappe.session.user);
//         }

//         // Hide grid buttons (Add Row, Bulk Edit, etc)
//     frappe.after_ajax(() => {
//         if (frm.fields_dict.direct_cut_stone_details) {
//             let grid = frm.fields_dict.direct_cut_stone_details.grid;

//             // Hide Add Row button in footer
//             $(grid.wrapper).find(".grid-add-row").hide();
//             $(grid.wrapper).find(".grid-add-row-container").hide();

//             // Hide "Add Multiple" button
//             $(grid.wrapper).find(".btn-open-row").hide();

//             // Hide empty message
//             $(grid.wrapper).find(".grid-empty").hide();

//             // Disable manual row creation
//             grid.cannot_add_rows = true;

//             // Disable manual remove row icon per row
//             grid.cannot_delete_rows = false; // keep delete working
//         }
//     });
// },
//     after_save(frm) {
//         // Sync order_id UI update
//         frappe.call({
//             method: "frappe.client.get",
//             args: {
//                 doctype: "Direct Cut Stone",
//                 name: frm.doc.name
//             },
//             callback(r) {
//                 if (r.message?.order_id && frm.doc.order_id !== r.message.order_id) {
//                     frm.set_value("order_id", r.message.order_id);
//                     frm.refresh_field("order_id");
//                 }
//             }
//         });

//         setTimeout(() => {
//             if (frm.doc.docstatus === 2) {
//                 $('button[data-label="Amend"]').hide();
//             }
//         }, 300);
//     },

//     // -----------------------------------------------------
//     // WORKFLOW — PLACE ORDER
//     // -----------------------------------------------------
//     place_order(frm) {
//         frappe.confirm("Do you want to place this order?", () => {

//             frm.save().then(() => {

//                 frappe.xcall("frappe.model.workflow.apply_workflow", {
//                     doc: frm.doc,
//                     action: "Place Order"
//                 }).then(() => {

//                     frappe.call({
//                         method: "baps.baps.doctype.direct_cut_stone.direct_cut_stone.place_order_and_sync",
//                         args: { order_docname: frm.doc.name },
//                         freeze: true,
//                         freeze_message: "Syncing order...",
//                         callback() {
//                             frappe.show_alert("Order synced successfully!");
//                             frm.reload_doc();
//                         }
//                     });

//                 });

//             });

//         });
//     },

//     // -----------------------------------------------------
//     // WORKFLOW — CANCEL ORDER
//     // -----------------------------------------------------
//     cancel_order(frm) {
//         frappe.confirm("Are you sure you want to cancel this order?", () => {

//             frappe.xcall("frappe.model.workflow.apply_workflow", {
//                 doc: frm.doc,
//                 action: "Cancel Order"
//             }).then(() => {

//                 frappe.call({
//                     method: "baps.baps.doctype.direct_cut_stone.direct_cut_stone.clear_order_id_in_size_list",
//                     args: { order_id: frm.doc.order_id },
//                     freeze: true,
//                     freeze_message: "Cancelling...",
//                     callback() {
//                         frappe.show_alert("Order cancelled.");
//                         frm.reload_doc();
//                     }
//                 });

//             });

//         });
//     }
// });


// // ===================================================================
// // 2️⃣ FETCH STONES (Project-wise)
// // ===================================================================
// function fetch_and_show_stones(frm) {

//     if (!frm.doc.baps_project) {
//         frappe.msgprint("Please select BAPS Project first.");
//         return;
//     }

//     frappe.call({
//         method: "baps.baps.doctype.direct_cut_stone.direct_cut_stone.get_published_stones",
//         args: {
//             baps_project: frm.doc.baps_project   // 🔥 IMPORTANT: filter by project
//         },
//         freeze: true,
//         freeze_message: "Fetching stones...",
//         callback(r) {
//             const stones = r.message || [];
//             if (!stones.length) {
//                 frappe.msgprint("No stones found for this project.");
//                 return;
//             }

//             // FIXED FUNCTION NAME
//             show_stone_selection_dialog(frm, stones);
//         }
//     });
// }


// // ===================================================================
// // 3️⃣ BIG SELECTION DIALOG UI (UPDATED WITH SEARCH + SMALL BOXES)
// // ===================================================================
// function show_stone_selection_dialog(frm, stones) {

//     const d = new frappe.ui.Dialog({
//         title: "Select Stones",
//         size: "extra-large",
//         fields: [
//             { fieldname: "filters_html", fieldtype: "HTML" },
//             { fieldname: "stones_html", fieldtype: "HTML" }
//         ],
//         primary_action_label: "Add Selected Stones",
//         primary_action() {

//     const main = d.$wrapper.find("#main_part_box input").val();
//     const sub = d.$wrapper.find("#sub_part_box input").val();

//     if (!main || !sub) {
//         frappe.msgprint("Main Part & Sub Part are required.");
//         return;
//     }

//     const selected_codes = [];
//     d.$wrapper.find(".stone-checkbox:checked").each(function () {
//         selected_codes.push($(this).data("code"));
//     });

//     // ⭐ Missing validation FIXED (same as Direct Cut Stone)
//     if (!selected_codes.length) {
//         frappe.msgprint("Select at least one stone.");
//         return;
//     }

//     let added = 0;

//     selected_codes.forEach(code => {
//         const stone = stones.find(s => s.stone_code === code);
//         if (stone) {

//             let row = frm.add_child("direct_cut_stone_details");

//             row.main_part = main;
//             row.sub_part = sub;

//             row.stone_code = stone.stone_code;
//             row.l1 = stone.l1;
//             row.l2 = stone.l2;
//             row.b1 = stone.b1;
//             row.b2 = stone.b2;
//             row.h1 = stone.h1;
//             row.h2 = stone.h2;
//             row.volume = stone.volume;

//             added++;
//         }
//     });

//     frm.refresh_field("direct_cut_stone_details");
//     frappe.show_alert(`${added} stone(s) added.`);
//     d.hide();
//         }
//     });

//     // ---------- Filter Inputs WITHOUT Search ----------
//     const filters_ui = `
//         <div style="display:flex; gap:10px; margin-bottom:10px; align-items:center;">
//             <div id="main_part_box" style="width:25%;"></div>
//             <div id="sub_part_box" style="width:25%;"></div>
//         </div>
//         <hr>
//     `;

//     d.fields_dict.filters_html.$wrapper.html(filters_ui);

//     // ---------- Controls (MANDATORY) ----------
//     frappe.ui.form.make_control({
//         parent: d.$wrapper.find("#main_part_box"),
//         df: {
//             fieldtype: "Link",
//             label: "Main Part",
//             options: "Main Part",
//             reqd: 1,
//             onchange: () => update_stones_table(d, stones)
//         },
//         render_input: true
//     });

//     frappe.ui.form.make_control({
//         parent: d.$wrapper.find("#sub_part_box"),
//         df: {
//             fieldtype: "Link",
//             label: "Sub Part",
//             options: "Sub Part",
//             reqd: 1,
//             onchange: () => update_stones_table(d, stones)
//         },
//         render_input: true
//     });

//     d.show();
//     update_stones_table(d, stones);
// }

// // ===================================================================
// // 4️⃣ FILTERED STONE TABLE
// // ===================================================================
// function update_stones_table(dialog, stones) {

//     const main = dialog.fields_dict.filters_html.$wrapper.find("#main_part_box input").val();
//     const sub = dialog.fields_dict.filters_html.$wrapper.find("#sub_part_box input").val();

//     let filtered = stones;

//     if (main) filtered = filtered.filter(s => s.main_part === main);
//     if (sub) filtered = filtered.filter(s => s.sub_part === sub);

//     if (!filtered.length) {
//         dialog.fields_dict.stones_html.$wrapper.html(
//             `<p style="text-align:center;">No stones found.</p>`
//         );
//         return;
//     }

//     let html = `
//         <div style="max-height:420px;overflow:auto;border:1px solid #ddd;border-radius:6px;">
//         <table class="table table-bordered table-sm">
//             <thead>
//                 <tr>
//                     <th>Select</th>
//                     <th>Stone Code</th>
//                     <th>L1</th><th>L2</th>
//                     <th>B1</th><th>B2</th>
//                     <th>H1</th><th>H2</th>
//                     <th>Volume</th>
//                 </tr>
//             </thead>
//             <tbody>
//     `;

//     filtered.forEach(s => {
//         html += `
//             <tr>
//                 <td><input type="checkbox" class="stone-checkbox" data-code="${s.stone_code}"></td>
//                 <td>${s.stone_code}</td>
//                 <td>${s.l1}</td><td>${s.l2}</td>
//                 <td>${s.b1}</td><td>${s.b2}</td>
//                 <td>${s.h1}</td><td>${s.h2}</td>
//                 <td>${s.volume}</td>
//             </tr>
//         `;
//     });

//     html += `
//             </tbody>
//         </table>
//         </div>
//         <div style="text-align:right;padding:5px;font-weight:600;">
//             ${filtered.length} stone(s) found.
//         </div>
//     `;

//     dialog.fields_dict.stones_html.$wrapper.html(html);
// }


// // =====================================================
// // DIRECT CUT STONE — FULL EXIT & BACK-BUTTON LOCKDOWN
// // =====================================================

// let dcs_exit_dirty = false;
// let dcs_force_block = true;


// // -----------------------------------------------------
// // 0️⃣ DISABLE BROWSER BACK BUTTON BY HISTORY TRICK
// // -----------------------------------------------------
// window.history.pushState(null, "", window.location.href);
// window.addEventListener("popstate", function () {
//     window.history.pushState(null, "", window.location.href);
//     dcs_show_exit_popup(cur_frm);
// });


// // -----------------------------------------------------
// // 1️⃣ FORM EVENTS
// // -----------------------------------------------------
// frappe.ui.form.on("Direct Cut Stone", {

//     refresh(frm) {
//         // Always show Cancel button
//         frm.add_custom_button("Cancel", () => {
//             dcs_show_exit_popup(frm);
//         }).addClass("btn-danger");

//         dcs_force_block = true;
//     },

//     "*"(frm) {
//         if (frm.is_dirty()) {
//             dcs_exit_dirty = true;
//             dcs_force_block = true;
//         }
//     }
// });


// // -----------------------------------------------------
// // 2️⃣ BLOCK ERPNext ROUTER NAVIGATION
// // -----------------------------------------------------
// frappe.router.on("change", () => {
//     if (cur_frm?.doctype === "Direct Cut Stone" && dcs_force_block) {
//         frappe.router.back();
//         dcs_show_exit_popup(cur_frm);
//     }
// });


// // -----------------------------------------------------
// // 3️⃣ BLOCK REFRESH / CLOSE
// // -----------------------------------------------------
// window.addEventListener("beforeunload", function (e) {
//     if (dcs_force_block) {
//         e.preventDefault();
//         e.returnValue = "";
//     }
// });


// // -----------------------------------------------------
// // 4️⃣ EXIT POPUP
// // -----------------------------------------------------
// function dcs_show_exit_popup(frm) {

//     let d = new frappe.ui.Dialog({
//         title: "Leave Page?",
//         size: "small",
//         fields: [{
//             fieldtype: "HTML",
//             fieldname: "msg",
//             options: `
//                 <p style="font-size:14px; margin-top:10px;">
//                     Are you sure you want to leave this page?
//                     <br><br><b>Unsaved changes will be lost.</b>
//                 </p>
//             `
//         }],
//         primary_action_label: "Yes, Leave",
//         primary_action() {

//             dcs_exit_dirty = false;
//             dcs_force_block = false;
//             d.hide();

//             // ⭐ Redirect to 5 button page
//             frappe.set_route("Form", "Purchase Material", "new-purchase-material");
//         }
//     });

//     d.set_secondary_action_label("No");
//     d.set_secondary_action(() => d.hide());

//     d.$wrapper.find(".modal")
//         .attr("data-backdrop", "static")
//         .attr("data-keyboard", "false");

//     d.show();
// }
