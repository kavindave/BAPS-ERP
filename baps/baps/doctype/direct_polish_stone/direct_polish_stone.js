// // ===================================================================
// // DIRECT POLISH STONE — MAIN CUSTOM SCRIPT (FINAL VERSION)
// // ===================================================================

// // -----------------------------------------------------
// // 1️⃣ FORM EVENTS
// // -----------------------------------------------------
// frappe.ui.form.on("Direct Polish Stone", {

//     refresh(frm) {

//         // Fix Show Stones button
//         setTimeout(() => {
//             const btn = $('button:contains("Show Stones")');
//             btn.addClass('baps-orange');
//             btn.off("click").on("click", () => fetch_polish_stones(frm));
//         }, 300);

//         // Add CANCEL Exit protection button
//         frm.add_custom_button("Cancel", () => {
//             polish_exit_popup(frm);
//         }).addClass("btn-danger");
//     },

//     onload(frm) {
//         // Auto Ordered By
//         if (!frm.doc.ordered_by) {
//             frm.set_value("ordered_by", frappe.session.user_fullname || frappe.session.user);
//         }
//          // 🚫 Prevent manual add — only dialog add allowed
//     frappe.after_ajax(() => {

//         if (frm.fields_dict.direct_polish_stone_details) {

//             let grid = frm.fields_dict.direct_polish_stone_details.grid;

//             // Hide Add Row button
//             $(grid.wrapper).find(".grid-add-row").hide();
//             $(grid.wrapper).find(".grid-add-row-container").hide();

//             // Hide Add Multiple
//             $(grid.wrapper).find(".btn-open-row").hide();

//             // Hide empty message
//             $(grid.wrapper).find(".grid-empty").hide();

//             // Prevent manual add
//             grid.cannot_add_rows = true;

//             // Allow delete (important)
//             grid.cannot_delete_rows = false;
//         }
//     }); 
//     }
// });


// // ===================================================================
// // 2️⃣ FETCH POLISHING REQUIRED STONES
// // ===================================================================
// function fetch_polish_stones(frm) {

//     if (!frm.doc.baps_project) {
//         frappe.msgprint("Please select BAPS Project first.");
//         return;
//     }

//     frappe.call({
//         method: "baps.baps.doctype.direct_polish_stone.direct_polish_stone.get_polish_required_stones",
//         args: {
//             baps_project: frm.doc.baps_project
//         },
//         freeze: true,
//         freeze_message: "Fetching polishing-required stones...",
//         callback(r) {

//             const stones = r.message || [];

//             if (!stones.length) {
//                 frappe.msgprint("No polishing-required stones found.");
//                 return;
//             }

//             polish_dialog(frm, stones);
//         }
//     });
// }



// // ===================================================================
// // 3️⃣ POLISH SELECTION DIALOG (WITH MAIN + SUB PART)
// // ===================================================================
// function polish_dialog(frm, stones) {

//     const d = new frappe.ui.Dialog({
//         title: "Select Polishing Stones",
//         size: "extra-large",
//         fields: [
//             { fieldname: "filters_html", fieldtype: "HTML" },
//             { fieldname: "stones_html", fieldtype: "HTML" }
//         ],
//         primary_action_label: "Add Selected",
//         primary_action() {

//             const main = d.$wrapper.find("#main_part_box input").val();
//             const sub = d.$wrapper.find("#sub_part_box input").val();

//             if (!main || !sub) {
//                 frappe.msgprint("Main Part & Sub Part are mandatory.");
//                 return;
//             }

//             const selected = [];
//             d.$wrapper.find(".stone-checkbox:checked").each(function () {
//                 selected.push($(this).data("code"));
//             });

//             if (!selected.length) {
//                 frappe.msgprint("Please select at least one stone.");
//                 return;
//             }

//             let added = 0;

//             selected.forEach(code => {
//                 const stone = stones.find(s => s.stone_code === code);
//                 if (stone) {
//                     let row = frm.add_child("direct_polish_stone_details");

//                     row.main_part = main;
//                     row.sub_part  = sub;

//                     row.stone_code = stone.stone_code;
//                     row.l1 = stone.l1;
//                     row.l2 = stone.l2;
//                     row.b1 = stone.b1;
//                     row.b2 = stone.b2;
//                     row.h1 = stone.h1;
//                     row.h2 = stone.h2;
//                     row.volume = stone.volume;

//                     added++;
//                 }
//             });

//             frm.refresh_field("direct_polish_stone_details");
//             frappe.show_alert(`${added} stone(s) added.`);
//             d.hide();
//         }
//     });


//     // -----------------------------------------------------------------
//     // FILTER AREA (Main Part + Sub Part)
//     // -----------------------------------------------------------------
//     const filter_ui = `
//         <div style="display:flex; gap:10px; margin-bottom:10px;">
//             <div id="main_part_box" style="width:25%"></div>
//             <div id="sub_part_box" style="width:25%"></div>
//         </div>
//         <hr>
//     `;
//     d.fields_dict.filters_html.$wrapper.html(filter_ui);

//     frappe.ui.form.make_control({
//         parent: d.$wrapper.find("#main_part_box"),
//         df: {
//             fieldtype: "Link",
//             label: "Main Part",
//             options: "Main Part",
//             reqd: 1,
//             onchange: () => filter_polish_table(d, stones)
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
//             onchange: () => filter_polish_table(d, stones)
//         },
//         render_input: true
//     });


//     // build initial table
//     d.show();
//     filter_polish_table(d, stones);
// }



// // ===================================================================
// // 4️⃣ BUILD + FILTER TABLE
// // ===================================================================
// function filter_polish_table(dialog, stones) {

//     const main = dialog.$wrapper.find("#main_part_box input").val();
//     const sub  = dialog.$wrapper.find("#sub_part_box input").val();

//     let filtered = stones;

//     if (main) filtered = filtered.filter(s => s.main_part === main);
//     if (sub)  filtered = filtered.filter(s => s.sub_part === sub);

//     if (!filtered.length) {
//         dialog.fields_dict.stones_html.$wrapper.html(`<p>No stones found.</p>`);
//         return;
//     }

//     let html = `
//         <div style="max-height:420px;overflow:auto;border:1px solid #ccc;border-radius:6px;">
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

//     html += `</tbody></table></div>`;
//     dialog.fields_dict.stones_html.$wrapper.html(html);
// }
// frappe.ui.form.on("Direct Polish Stone", {

//     // -------------------------------------------
//     // WORKFLOW — PLACE ORDER
//     // -------------------------------------------
//     place_order(frm) {
//         frappe.confirm("Do you want to place this order?", () => {

//             frm.save().then(() => {

//                 frappe.xcall("frappe.model.workflow.apply_workflow", {
//                     doc: frm.doc,
//                     action: "Place Order"
//                 }).then(() => {

//                     frappe.call({
//                         method: "baps.baps.doctype.direct_polish_stone.direct_polish_stone.place_order_and_sync",
//                         args: { order_docname: frm.doc.name },
//                         freeze: true,
//                         freeze_message: "Syncing polish order...",
//                         callback() {
//                             frappe.show_alert("Order placed!");
//                             frm.reload_doc();
//                         }
//                     });

//                 });

//             });

//         });
//     },

//     // -------------------------------------------
//     // WORKFLOW — CANCEL ORDER
//     // -------------------------------------------
//     cancel_order(frm) {
//         frappe.confirm("Are you sure you want to cancel this order?", () => {

//             frappe.xcall("frappe.model.workflow.apply_workflow", {
//                 doc: frm.doc,
//                 action: "Cancel Order"
//             }).then(() => {

//                 frappe.call({
//                     method: "baps.baps.doctype.direct_polish_stone.direct_polish_stone.clear_order_id_in_size_list",
//                     args: { order_id: frm.doc.order_id },
//                     freeze: true,
//                     freeze_message: "Cancelling polish order...",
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
// // 5️⃣ EXIT PROTECTION (SAME AS CUT STONE)
// // ===================================================================
// let polish_exit_dirty = false;
// let polish_force_block = true;

// // Browser back button block
// window.history.pushState(null, "", window.location.href);
// window.addEventListener("popstate", function () {
//     window.history.pushState(null, "", window.location.href);
//     polish_exit_popup(cur_frm);
// });

// // Detect edits
// frappe.ui.form.on("Direct Polish Stone", {
//     "*"(frm) {
//         if (frm.is_dirty()) {
//             polish_exit_dirty = true;
//             polish_force_block = true;
//         }
//     }
// });

// // ERPNext Router block
// frappe.router.on("change", () => {
//     if (cur_frm?.doctype === "Direct Polish Stone" && polish_force_block) {
//         frappe.router.back();
//         polish_exit_popup(cur_frm);
//     }
// });

// // Browser refresh block
// window.addEventListener("beforeunload", function (e) {
//     if (polish_force_block) {
//         e.preventDefault();
//         e.returnValue = "";
//     }
// });


// // EXIT POPUP
// function polish_exit_popup(frm) {

//     let d = new frappe.ui.Dialog({
//         title: "Leave Polish Stone Form?",
//         size: "small",
//         fields: [{
//             fieldtype: "HTML",
//             fieldname: "msg",
//             options: `
//                 <p>Are you sure you want to leave?<br><b>Unsaved changes will be lost.</b></p>
//             `
//         }],
//         primary_action_label: "Yes, Leave",
//         primary_action() {
//             polish_force_block = false;
//             polish_exit_dirty = false;
//             d.hide();
//             frappe.set_route("Form", "Purchase Material", "new-purchase-material");
//         }
//     });

//     d.set_secondary_action_label("No");
//     d.set_secondary_action(() => d.hide());
//     d.show();
// }
