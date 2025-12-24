/* eslint-disable */
(function () {

    // ======================================================
    // PART 1 — CONSTANTS + SECTION CONFIG
    // ======================================================
    const SECTIONS = {
        direct_cut: {
            top_button: "direct_cut_stone",
            section: "direct_cut_stone_section",
            section_break: "section_break_mjkj",
            project_field: "baps_project",
            child_table: "direct_cut_stone_details",
            api_mode: "cut",
            show_field: "show_stones",
            pm_order_field: "order_id",
            required_fields: ["baps_project"]
        },
        direct_carved: {
            top_button: "direct_carved_stone",
            section: "direct_carved_stone_section",
            section_break: "section_break_omra",
            project_field: "baps_projectt",
            child_table: "direct_carved_stone_details",
            api_mode: "carve",
            show_field: "show_stoness",
            pm_order_field: "carving_id",
            required_fields: ["baps_projectt"]
        },
        direct_polish: {
            top_button: "direct_polish_stone",
            section: "direct_polish_stone_section",
            section_break: "section_break_vnpr",
            project_field: "baps_projecttt",
            child_table: "direct_polish_stone_details",
            api_mode: "polish",
            show_field: "show_stonesss",
            pm_order_field: "polishing_id",
            required_fields: ["baps_projecttt"]
        },
        block: {
            top_button: "block_order",
            section: "block_orderr_section",

            section_breaks: [
                "section_break_yoyc",
                "section_break_ekeb",
                "section_break_laae"
            ],

            project_field: "baps_projectttt",
            child_table: "order_detail",
            pm_order_field: "block_order_id",
            required_fields: ["baps_projectttt"]
        },
        lot: {
            top_button: "lot_order",
            section: "lot_orderr",
            section_break: "section_break_ohdy",
            project_field: "baps_projecttttt",
            pm_order_field: "lot_order_id",
            required_fields: ["baps_projecttttt"]
        }
    };

    const TOP_BUTTONS = [
        SECTIONS.direct_cut.top_button,
        SECTIONS.direct_carved.top_button,
        SECTIONS.direct_polish.top_button,
        SECTIONS.block.top_button,
        SECTIONS.lot.top_button
    ];

    function safe(fn) { try { fn(); } catch (e) {} }

    // ======================================================
    // PART 2 — SHOW/HIDE SECTIONS + TOP BUTTON LOGIC
    // ======================================================
    function show_top_buttons(frm) {
        TOP_BUTTONS.forEach(fn =>
            safe(() => frm.fields_dict[fn]?.$wrapper?.show())
        );
    }

    function hide_sections_except(frm, key) {
        Object.keys(SECTIONS).forEach(k => {
            const s = SECTIONS[k];
            const hide = (k !== key);

            safe(() => frm.set_df_property(s.section, "hidden", hide));
            if (s.section_break)
                safe(() => frm.set_df_property(s.section_break, "hidden", hide));

            if (s.section_breaks)
                s.section_breaks.forEach(sb =>
                    safe(() => frm.set_df_property(sb, "hidden", hide))
                );
        });
    }

    function show_section(frm, key) {
        const s = SECTIONS[key];
        safe(() => {
            frm.set_df_property(s.section, "hidden", 0);
            if (s.section_break) frm.set_df_property(s.section_break, "hidden", 0);
        });
        frm.scroll_to_field(s.section);
    }

    function bind_top_buttons(frm) {
        TOP_BUTTONS.forEach(fn => {
            safe(() => {
                const wrapper = frm.fields_dict?.[fn]?.$wrapper;
                if (!wrapper) return;

                wrapper.show();
                const btn = wrapper.find("button");
                if (!btn.length) return;

                btn.off(`click.baps.${fn}`);
                btn.on(`click.baps.${fn}`, function () {

                    TOP_BUTTONS.forEach(tfn =>
                        safe(() => frm.fields_dict[tfn]?.$wrapper.hide())
                    );

                    const key = Object.keys(SECTIONS)
                        .find(k => SECTIONS[k].top_button === fn);

                    hide_sections_except(frm, key);
                    show_section(frm, key);
                });
            });
        });
    }

    // ======================================================
    // PART 3 — BIND SHOW STONES (CUT / CARVE / POLISH)
    // ======================================================
    function validate_required_for_section(frm, sectionKey) {
        const s = SECTIONS[sectionKey];
        const missing = (s.required_fields || []).filter(f => !frm.doc[f]);
        return { ok: missing.length === 0 };
    }

    function bind_show_stone_fields(frm) {
        Object.keys(SECTIONS).forEach(sectionKey => {

            const s = SECTIONS[sectionKey];
            if (!s.show_field) return;

            const field = frm.fields_dict[s.show_field];
            if (!field) return;

            if (field.$wrapper.hasClass("baps-show-bound")) return;
            field.$wrapper.addClass("baps-show-bound");

            field.$wrapper.find("button").on("click", () => {

                if (!validate_required_for_section(frm, sectionKey).ok) {
                    return frappe.msgprint("Please select Project first.");
                }

                if (sectionKey === "direct_cut") return fetch_cut_stones_and_open_dialog(frm);
                if (sectionKey === "direct_carved") return fetch_carved_stones_and_open_dialog(frm);
                if (sectionKey === "direct_polish") return fetch_polish_stones_and_open_dialog(frm);
            });
        });
    }

    // ======================================================
    // PART 4 — FETCH FUNCTIONS (CALL BACKEND & OPEN NEW DIALOGS)
    // ======================================================
    function fetch_cut_stones_and_open_dialog(frm) {
        frappe.call({
            method: "baps.baps.doctype.purchase_material.purchase_material.get_filtered_size_list_items",
            args: { baps_project: frm.doc.baps_project },
            freeze: true,
            freeze_message: "Fetching stones...",
            callback(r) {
                const stones = r.message || [];
                if (!stones.length) return frappe.msgprint("No stones found.");
                pm_show_stone_selection_dialog(frm, stones);
            }
        });
    }

    function fetch_carved_stones_and_open_dialog(frm) {
        const proj_field = SECTIONS.direct_carved.project_field;
        const proj_value = frm.doc[proj_field];

        frappe.call({
            method: "baps.baps.doctype.purchase_material.purchase_material.get_carving_required_stones",
            args: { baps_project: proj_value },
            freeze: true,
            freeze_message: "Loading carving-required stones...",
            callback(r) {
                const stones = r.message || [];
                if (!stones.length) return frappe.msgprint("No carving-required stones found.");
                pm_show_carved_selection_dialog(frm, stones);
            }
        });
    }

    function fetch_polish_stones_and_open_dialog(frm) {
        const proj_field = SECTIONS.direct_polish.project_field;
        const proj_value = frm.doc[proj_field];

        frappe.call({
            method: "baps.baps.doctype.purchase_material.purchase_material.get_polishing_required_stones",
            args: { baps_project: proj_value },
            freeze: true,
            freeze_message: "Loading polishing-required stones...",
            callback(r) {
                const stones = r.message || [];
                if (!stones.length) return frappe.msgprint("No polishing-required stones found.");
                pm_show_polish_selection_dialog(frm, stones);
            }
        });
    }

    // ======================================================
    // PART 5 — *** NEW DIRECT CUT DIALOG (FINAL) ***
    // ======================================================
    function pm_show_stone_selection_dialog(frm, stones) {

        const d = new frappe.ui.Dialog({
            title: "Select Stones (Direct Cut)",
            size: "extra-large",
            fields: [
                { fieldname: "filters_html", fieldtype: "HTML" },
                { fieldname: "stones_html", fieldtype: "HTML" }
            ],
            primary_action_label: "Add Selected Stones",
            primary_action() {

                const main = d.$wrapper.find("#pm_main_box input").val();
                const sub = d.$wrapper.find("#pm_sub_box input").val();

                if (!main || !sub)
                    return frappe.msgprint("Main Part & Sub Part are required.");

                const selected_codes = [];
                d.$wrapper.find(".stone-checkbox:checked").each(function () {
                    selected_codes.push($(this).data("code"));
                });

                if (!selected_codes.length)
                    return frappe.msgprint("Select at least one stone.");

                let added = 0;

                selected_codes.forEach(code => {
                    const st = stones.find(s => s.stone_code === code);
                    if (!st) return;

                    let row = frm.add_child("direct_cut_stone_details");

                    row.main_part = main;
                    row.sub_part = sub;
                    row.stone_code = st.stone_code;
                    row.l1 = st.l1;
                    row.l2 = st.l2;
                    row.b1 = st.b1;
                    row.b2 = st.b2;
                    row.h1 = st.h1;
                    row.h2 = st.h2;
                    row.volume = st.volume;

                    added++;
                });

                frm.refresh_field("direct_cut_stone_details");
                frappe.show_alert(`${added} stone(s) added.`);
                d.hide();
            }
        });

        d.show();

        // Render Filter Controls
        d.fields_dict.filters_html.$wrapper.html(`
            <div style="display:flex; gap:12px;">
                <div id="pm_main_box" style="width:25%;"></div>
                <div id="pm_sub_box" style="width:25%;"></div>
            </div>
            <hr>
        `);

        // Main Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_main_box"),
            df: {
                fieldtype: "Link",
                label: "Main Part",
                options: "Main Part",
                reqd: 1,
                onchange: () => pm_update_stones_table(d, stones)
            },
            render_input: true
        });

        // Sub Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_sub_box"),
            df: {
                fieldtype: "Link",
                label: "Sub Part",
                options: "Sub Part",
                reqd: 1,
                onchange: () => pm_update_stones_table(d, stones)
            },
            render_input: true
        });

        pm_update_stones_table(d, stones);
    }

    function pm_update_stones_table(dialog, stones) {
        const main = dialog.$wrapper.find("#pm_main_box input").val();
        const sub = dialog.$wrapper.find("#pm_sub_box input").val();

        let filtered = stones;

        if (main) filtered = filtered.filter(s => s.main_part === main);
        if (sub) filtered = filtered.filter(s => s.sub_part === sub);

        if (!filtered.length) {
            dialog.fields_dict.stones_html.$wrapper.html(`
                <p style="text-align:center;">No stones found.</p>
            `);
            return;
        }

        let html = `
            <div style="max-height:420px;overflow:auto;border:1px solid #ddd;border-radius:6px;">
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>Select</th>
                            <th>Stone Code</th>
                            <th>L1</th><th>L2</th>
                            <th>B1</th><th>B2</th>
                            <th>H1</th><th>H2</th>
                            <th>Volume</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        filtered.forEach(s => {
            html += `
                <tr>
                    <td><input type="checkbox" class="stone-checkbox" data-code="${s.stone_code}"></td>
                    <td>${s.stone_code}</td>
                    <td>${s.l1}</td><td>${s.l2}</td>
                    <td>${s.b1}</td><td>${s.b2}</td>
                    <td>${s.h1}</td><td>${s.h2}</td>
                    <td>${s.volume}</td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
            <div style="text-align:right;padding:6px;">${filtered.length} stone(s) found.</div>
        `;

        dialog.fields_dict.stones_html.$wrapper.html(html);
    }

    // ======================================================
    // PART 6 — *** NEW CARVED DIALOG (same UI as cut) ***
    // ======================================================
    function pm_show_carved_selection_dialog(frm, stones) {

        const d = new frappe.ui.Dialog({
            title: "Select Stones (Direct Carved)",
            size: "extra-large",
            fields: [
                { fieldname: "filters_html", fieldtype: "HTML" },
                { fieldname: "stones_html", fieldtype: "HTML" }
            ],
            primary_action_label: "Add Selected Stones",
            primary_action() {

                const main = d.$wrapper.find("#pm_main_box_carve input").val();
                const sub = d.$wrapper.find("#pm_sub_box_carve input").val();

                if (!main || !sub)
                    return frappe.msgprint("Main Part & Sub Part are required.");

                const selected_codes = [];
                d.$wrapper.find(".stone-checkbox:checked").each(function () {
                    selected_codes.push($(this).data("code"));
                });

                if (!selected_codes.length)
                    return frappe.msgprint("Select at least one stone.");

                let added = 0;

                selected_codes.forEach(code => {
                    const st = stones.find(s => s.stone_code === code);
                    if (!st) return;

                    let row = frm.add_child("direct_carved_stone_details");

                    row.main_part = main;
                    row.sub_part = sub;
                    row.stone_code = st.stone_code;
                    row.l1 = st.l1;
                    row.l2 = st.l2;
                    row.b1 = st.b1;
                    row.b2 = st.b2;
                    row.h1 = st.h1;
                    row.h2 = st.h2;
                    row.volume = st.volume;

                    added++;
                });

                frm.refresh_field("direct_carved_stone_details");
                frappe.show_alert(`${added} carved stone(s) added.`);
                d.hide();
            }
        });

        d.show();

        // Render Filter Controls
        d.fields_dict.filters_html.$wrapper.html(`
            <div style="display:flex; gap:12px;">
                <div id="pm_main_box_carve" style="width:25%;"></div>
                <div id="pm_sub_box_carve" style="width:25%;"></div>
            </div>
            <hr>
        `);

        // Main Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_main_box_carve"),
            df: {
                fieldtype: "Link",
                label: "Main Part",
                options: "Main Part",
                reqd: 1,
                onchange: () => pm_update_stones_table_carve(d, stones)
            },
            render_input: true
        });

        // Sub Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_sub_box_carve"),
            df: {
                fieldtype: "Link",
                label: "Sub Part",
                options: "Sub Part",
                reqd: 1,
                onchange: () => pm_update_stones_table_carve(d, stones)
            },
            render_input: true
        });

        pm_update_stones_table_carve(d, stones);
    }

    function pm_update_stones_table_carve(dialog, stones) {
        const main = dialog.$wrapper.find("#pm_main_box_carve input").val();
        const sub = dialog.$wrapper.find("#pm_sub_box_carve input").val();

        let filtered = stones;

        if (main) filtered = filtered.filter(s => s.main_part === main);
        if (sub) filtered = filtered.filter(s => s.sub_part === sub);

        if (!filtered.length) {
            dialog.fields_dict.stones_html.$wrapper.html(`<p style="text-align:center;">No stones found.</p>`);
            return;
        }

        let html = `
            <div style="max-height:420px;overflow:auto;border:1px solid #ddd;border-radius:6px;">
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>Select</th>
                            <th>Stone Code</th>
                            <th>L1</th><th>L2</th>
                            <th>B1</th><th>B2</th>
                            <th>H1</th><th>H2</th>
                            <th>Volume</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        filtered.forEach(s => {
            html += `
                <tr>
                    <td><input type="checkbox" class="stone-checkbox" data-code="${s.stone_code}"></td>
                    <td>${s.stone_code}</td>
                    <td>${s.l1}</td><td>${s.l2}</td>
                    <td>${s.b1}</td><td>${s.b2}</td>
                    <td>${s.h1}</td><td>${s.h2}</td>
                    <td>${s.volume}</td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
            <div style="text-align:right;padding:6px;">${filtered.length} stone(s) found.</div>
        `;

        dialog.fields_dict.stones_html.$wrapper.html(html);
    }

    // ======================================================
    // PART 7 — *** NEW POLISH DIALOG (same UI as cut) ***
    // ======================================================
    function pm_show_polish_selection_dialog(frm, stones) {

        const d = new frappe.ui.Dialog({
            title: "Select Stones (Direct Polish)",
            size: "extra-large",
            fields: [
                { fieldname: "filters_html", fieldtype: "HTML" },
                { fieldname: "stones_html", fieldtype: "HTML" }
            ],
            primary_action_label: "Add Selected Stones",
            primary_action() {

                const main = d.$wrapper.find("#pm_main_box_polish input").val();
                const sub = d.$wrapper.find("#pm_sub_box_polish input").val();

                if (!main || !sub)
                    return frappe.msgprint("Main Part & Sub Part are required.");

                const selected_codes = [];
                d.$wrapper.find(".stone-checkbox:checked").each(function () {
                    selected_codes.push($(this).data("code"));
                });

                if (!selected_codes.length)
                    return frappe.msgprint("Select at least one stone.");

                let added = 0;

                selected_codes.forEach(code => {
                    const st = stones.find(s => s.stone_code === code);
                    if (!st) return;

                    let row = frm.add_child("direct_polish_stone_details");

                    row.main_part = main;
                    row.sub_part = sub;
                    row.stone_code = st.stone_code;
                    row.l1 = st.l1;
                    row.l2 = st.l2;
                    row.b1 = st.b1;
                    row.b2 = st.b2;
                    row.h1 = st.h1;
                    row.h2 = st.h2;
                    row.volume = st.volume;

                    added++;
                });

                frm.refresh_field("direct_polish_stone_details");
                frappe.show_alert(`${added} polish stone(s) added.`);
                d.hide();
            }
        });

        d.show();

        // Render Filter Controls
        d.fields_dict.filters_html.$wrapper.html(`
            <div style="display:flex; gap:12px;">
                <div id="pm_main_box_polish" style="width:25%;"></div>
                <div id="pm_sub_box_polish" style="width:25%;"></div>
            </div>
            <hr>
        `);

        // Main Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_main_box_polish"),
            df: {
                fieldtype: "Link",
                label: "Main Part",
                options: "Main Part",
                reqd: 1,
                onchange: () => pm_update_stones_table_polish(d, stones)
            },
            render_input: true
        });

        // Sub Part field
        frappe.ui.form.make_control({
            parent: d.$wrapper.find("#pm_sub_box_polish"),
            df: {
                fieldtype: "Link",
                label: "Sub Part",
                options: "Sub Part",
                reqd: 1,
                onchange: () => pm_update_stones_table_polish(d, stones)
            },
            render_input: true
        });

        pm_update_stones_table_polish(d, stones);
    }

    function pm_update_stones_table_polish(dialog, stones) {
        const main = dialog.$wrapper.find("#pm_main_box_polish input").val();
        const sub = dialog.$wrapper.find("#pm_sub_box_polish input").val();

        let filtered = stones;

        if (main) filtered = filtered.filter(s => s.main_part === main);
        if (sub) filtered = filtered.filter(s => s.sub_part === sub);

        if (!filtered.length) {
            dialog.fields_dict.stones_html.$wrapper.html(`<p style="text-align:center;">No stones found.</p>`);
            return;
        }

        let html = `
            <div style="max-height:420px;overflow:auto;border:1px solid #ddd;border-radius:6px;">
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>Select</th>
                            <th>Stone Code</th>
                            <th>L1</th><th>L2</th>
                            <th>B1</th><th>B2</th>
                            <th>H1</th><th>H2</th>
                            <th>Volume</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        filtered.forEach(s => {
            html += `
                <tr>
                    <td><input type="checkbox" class="stone-checkbox" data-code="${s.stone_code}"></td>
                    <td>${s.stone_code}</td>
                    <td>${s.l1}</td><td>${s.l2}</td>
                    <td>${s.b1}</td><td>${s.b2}</td>
                    <td>${s.h1}</td><td>${s.h2}</td>
                    <td>${s.volume}</td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
            <div style="text-align:right;padding:6px;">${filtered.length} stone(s) found.</div>
        `;

        dialog.fields_dict.stones_html.$wrapper.html(html);
    }

    // ======================================================
    // PART 8 — BLOCK & LOT (UNCHANGED)
    // ======================================================
    function calculate_volume_and_validate_pm(frm, cdt, cdn) {
        try {
            var row = locals[cdt][cdn];
            var length = row.length || 0;
            var breadth = row.breadth || 0;
            var height = row.height || 0;
            var block_quantity = row.block_quantity || 0;
            var volume = (length * breadth * height * block_quantity) || 0;
            frappe.model.set_value(cdt, cdn, 'volume', volume);
        } catch(e) {}
    }

    function calculate_volumes_pm(frm) {
        if (!frm.doc.order_detail) return;
        frm.doc.order_detail.forEach(row => {
            calculate_volume_and_validate_pm(frm, row.doctype, row.name);
        });
    }

    function place_block_order_from_pm(frm) {
        if (!frm.doc.baps_projectttt)
            return frappe.msgprint("Please select Project for Block Order.");

        frappe.confirm(
            "Do you want to place this Block Order?",
            () => {
                frappe.call({
                    method: "baps.baps.doctype.purchase_material.purchase_material.place_block_order_and_sync",
                    args: { purchase_material_name: frm.doc.name },
                    freeze: true,
                    freeze_message: "Placing Block Order...",
                    callback(r) {
                        if (r.message) {
                            frappe.msgprint(`Block Order created: ${r.message}`);
                            frm.reload_doc();
                        }
                    }
                });
            }
        );
    }

    function cancel_block_order_from_pm(frm) {
        frappe.confirm(
            "Are you sure you want to cancel this Block Order?",
            () => {
                frappe.call({
                    method: "baps.baps.doctype.purchase_material.purchase_material.cancel_block_order",
                    args: { purchase_material_name: frm.doc.name },
                    freeze: true,
                    freeze_message: "Cancelling...",
                    callback() {
                        frappe.msgprint("Block Order cancelled.");
                        frm.reload_doc();
                    }
                });
            }
        );
    }

    function place_lot_order_from_pm(frm) {
        if (!frm.doc.baps_projecttttt)
            return frappe.msgprint("Please select Project for Lot Order.");

        frappe.call({
            method: "baps.baps.doctype.purchase_material.purchase_material.place_lot_order_and_sync",
            args: { purchase_material_name: frm.doc.name },
            freeze: true,
            freeze_message: "Placing Lot Order...",
            callback(r) {
                if (r.message) {
                    frappe.msgprint(`Lot Order created: ${r.message}`);
                    frm.reload_doc();
                }
            }
        });
    }

    function cancel_lot_order_from_pm(frm) {
        frappe.confirm(
            "Are you sure you want to cancel this Lot Order?",
            () => {
                frappe.call({
                    method: "baps.baps.doctype.purchase_material.purchase_material.cancel_lot_order",
                    args: { purchase_material_name: frm.doc.name },
                    freeze: true,
                    freeze_message: "Cancelling...",
                    callback() {
                        frappe.msgprint("Lot Order cancelled.");
                        frm.reload_doc();
                    }
                });
            }
        );
    }

    // ======================================================
    // PART 9 — EXIT PROTECTION
    // ======================================================
    let BAPS_ALLOW_NAV_ONCE = false;

    const BAPS_DIRTY_FORMS = [
        "Direct Cut Stone",
        "Direct Carved Stone",
        "Direct Polish Stone",
        "Block Order",
        "Lot Order"
    ];

    function baps_show_leave_popup(on_yes, on_no) {
        const d = new frappe.ui.Dialog({
            title: "Leave This Page?",
            size: "small",
            fields: [{
                fieldtype: "HTML",
                fieldname: "msg",
                options: `
                    <p>You have <b>unsaved changes</b>.<br>
                    Are you sure you want to leave?</p>
                `
            }],
            primary_action_label: "Yes, Leave",
            primary_action() {
                d.hide();
                BAPS_ALLOW_NAV_ONCE = true;
                if (on_yes) on_yes();
            }
        });

        d.set_secondary_action_label("No");
        d.set_secondary_action(() => { d.hide(); if (on_no) on_no(); });
        d.show();
    }

    window.addEventListener("popstate", function (e) {
        const frm = cur_frm;
        if (!frm) return;

        if (BAPS_ALLOW_NAV_ONCE) {
            BAPS_ALLOW_NAV_ONCE = false;
            return;
        }

        if (frm.is_dirty() && BAPS_DIRTY_FORMS.includes(frm.doctype)) {
            e.preventDefault();
            history.pushState(null, "", location.href);

            baps_show_leave_popup(() => frappe.set_route("List", "Purchase Material"));
        }
    });

    // ======================================================
    // PART 10 — FORM EVENTS
    // ======================================================
    frappe.ui.form.on("Purchase Material", {
        refresh(frm) {
            show_top_buttons(frm);
            bind_top_buttons(frm);
            bind_show_stone_fields(frm);

            try { calculate_volumes_pm(frm); } catch(e) {}
        },

        onload_post_render(frm) {
            show_top_buttons(frm);
            bind_top_buttons(frm);
        }
    });

    // GRID triggers
    frappe.ui.form.on("block order detail", {
        length: calculate_volume_and_validate_pm,
        breadth: calculate_volume_and_validate_pm,
        height: calculate_volume_and_validate_pm,
        block_quantity: calculate_volume_and_validate_pm
    });

})();
