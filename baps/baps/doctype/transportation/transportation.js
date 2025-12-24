/**
 * Filters the 'Gate Pass No' (Link to Gate Pass) based on the selected 'Gate Pass BookNo'.
 * @param {object} frm - The current form object.
 */
function apply_gate_pass_no_filter(frm) {
    if (frm.doc.gate_pass_bookno) {
        frm.set_query("gate_pass_no", function () {
            return {
                query: "baps.baps.doctype.transportation.transportation.get_available_gate_passes",
                filters: {
                    'gate_pass_bookno': frm.doc.gate_pass_bookno
                }
            };
        });
    }
}

/**
 * Toggles header fields (like site, vehicle details) to read-only
 * if the child table 'transport_item' has any items.
 * @param {object} frm - The current form object.
 */
function toggle_header_fields(frm) {
    let has_items = (frm.doc.transport_item || []).length > 0;

    let fields_to_lock = [
        "gate_pass_bookno",
        "gate_pass_no",
        "from_site",
        "to_site",
        "date",
        "sender_name",
        "vehicle_service_provider",
        "vehicle_number",
        "driver_name",
        "driver_mobile_no",
        "driver_name_manual",
        "driver_mobile_no_manual"
    ];

    fields_to_lock.forEach(field => {
        frm.set_df_property(field, "read_only", has_items ? 1 : 0);
    });
}

/**
 * Controls read-only status and row deletion rights for the 'transport_item' grid.
 * @param {object} frm - The current form object.
 */
function lock_transport_grid(frm) {
    const grid = frm.fields_dict.transport_item?.grid;
    if (!grid) return;

    // Never allow adding rows manually in the grid UI
    grid.cannot_add_rows = true;

    const is_sender = frappe.user_roles.includes('Transportation Sender');
    const is_receiver = frappe.user_roles.includes('Transportation Receiver');

    const parent_status = frm.doc.status || "Pending To Receive";
    const processedStatuses = ['Received', 'Not in this', 'Send to site'];

    const anyProcessed = (frm.doc.transport_item || []).some(r =>
        processedStatuses.includes(r.status)
    );

    const parentLocked = ['Full Received', 'Partially Received', 'Receiving'].includes(parent_status);

    // Sender may delete only:
    // - while creating (unsaved), OR
    // - saved but parent not locked AND no processed child statuses
    const allowSenderDelete =
        is_sender &&
        (frm.is_new() || (!parentLocked && !anyProcessed));

    // Apply delete permissions on the grid
    grid.cannot_delete_rows = !allowSenderDelete;
    grid.cannot_delete_all_rows = !allowSenderDelete;

    // Refresh necessary for header delete button/UI
    frm.refresh_field('transport_item');

    // Hide / show bulk “Remove” button(s)
    const $wrapper = $(grid.wrapper);
    const $bulkRemoveBtn = $wrapper.find('.grid-remove-rows, .grid-remove-all-rows');
    allowSenderDelete ? $bulkRemoveBtn.show() : $bulkRemoveBtn.hide();

    // Intercept per-row delete clicks as a hard stop
    $wrapper
        .off('click.transport_delete_guard')
        .on('click.transport_delete_guard', '.grid-delete-row', function (e) {
            if (!allowSenderDelete) {
                e.stopImmediatePropagation();
                frappe.msgprint(__('Row deletion is not allowed for this document.'));
                return false;
            }
        });

    // Make child cells read-only for core fields
    const gridField = frm.get_field("transport_item").grid;
    ['item_no', 'item_type', 'baps_project'].forEach(f => {
        gridField.update_docfield_property(f, 'read_only', 1);
    });

    // Receiver: can edit status + site until parent is locked
    const receiverCanEdit = is_receiver && !parentLocked;

    gridField.update_docfield_property('status', 'read_only', !receiverCanEdit);
    gridField.update_docfield_property('site', 'read_only', !receiverCanEdit);
}

/**
 * CUSTOM LOGIC: Filters the 'Status' Select field in the child table
 * to show 'Send to site' only if the parent's 'to_site' is a 'Main Site'.
 * Requires the field 'is_main_site_receiver' to be fetched from 'to_site.main_site'.
 * @param {object} frm - The current form object.
 */
function set_child_status_options(frm) {
    // Read the fetched status from the receiving site (Check field: 1 or 0)
    var is_main_site = frm.doc.is_main_site_receiver;

    // Base options (always available)
    var original_options = [
        "Received",
        "Not in this"
    ];

    if (is_main_site == 1) {
        // If it IS a Main Site (1), include "Send to site"
        original_options.push("Send to site");
    }

    var options_string = original_options.join('\n');

    // Apply the filtered options to the 'status' field in the child DocType
    frm.set_df_property('transport_item', 'options', options_string, 'status');

    // Refresh the table view to show the updated options immediately
    frm.refresh_field('transport_item');
}

/**
 * Handles fetching blocks for the 'Show Items' dialog.
 * (Logic kept as is)
 */
function update_items_list(dialog, frm) {
    const values = dialog.get_values();
    const $items_wrapper = dialog.fields_dict.items_html.$wrapper;
    const project = values?.baps_project;
    const item_type = values?.item_type;
    const from_site = frm.doc.from_site;

    if (!project || !item_type || !from_site) {
        $items_wrapper.html(`<p class="text-muted">Error: Missing Project, Item Type, or From Site.</p>`);
        return;
    }
    if (item_type !== "Block") {
        $items_wrapper.html(`<p class="text-muted">Only 'Block' is currently supported.</p>`);
        return;
    }

    const existing_blocks = (frm.doc.transport_item || [])
        .filter(row => row.item_type === "Block")
        .map(row => row.item_no);

    const new_filters = {
        'baps_project': project,
        'site': from_site,
        'transportation_status': 'Can Transit'
    };

    frappe.call({
        method: "frappe.client.get_list",
        args: {
            doctype: "Block",
            filters: new_filters,
            fields: ["name", "block_number", "site", "transportation_status"],
            limit_page_length: 1000
        },
        callback: function (r) {
            let blocks = r.message || [];
            const new_blocks = blocks.filter(b => !existing_blocks.includes(b.name));

            if (new_blocks.length === 0) {
                if (blocks.length > 0) {
                    $items_wrapper.html(`<p class="text-muted">All available blocks from this site have already been added.</p>`);
                } else {
                    $items_wrapper.html(`<p class="text-muted">No blocks found matching your criteria</p>`);
                }
                return;
            }

            let html = `<table class="table table-bordered table-sm" style="font-size: 12px;">
                            <thead class="text-muted">
                                <tr>
                                    <th style="width: 30px;"></th>
                                    <th>Block Number</th>
                                    <th>Site</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>`;
            new_blocks.forEach(block => {
                const block_id = frappe.utils.escape_html(block.name);
                const block_number = frappe.utils.escape_html(block.block_number || block.name);
                const site = frappe.utils.escape_html(block.site || "");
                const status = frappe.utils.escape_html(block.transportation_status || "");

                html += `
                    <tr>
                        <td><input type="checkbox" data-item-checkbox="1" data-item-id="${block_id}" /></td>
                        <td>${block_number}</td>
                        <td>${site}</td>
                        <td>${status}</td>
                    </tr>`;
            });
            html += `</tbody></table>`;

            $items_wrapper.html(`<div class="p-2 border rounded" style="max-height: 300px; overflow-y: auto;">${html}</div>`);
        }
    });
}

/**
 * Handles the 'Show Items' dialog initiation.
 * (Logic kept as is)
 */
function show_items_dialog(frm) {
    const d = new frappe.ui.Dialog({
        title: 'Select Items to Add',
        fields: [{
            label: 'Baps Project',
            fieldname: 'baps_project',
            fieldtype: 'Link',
            options: 'Baps Project',
            reqd: true,
            default: frm.doc.baps_project,
            read_only: 1
        },
        {
            label: 'Item Type',
            fieldname: 'item_type',
            fieldtype: 'Link',
            options: 'Item Type',
            reqd: true,
            default: frm.doc.item_type,
            read_only: 1
        },
        { fieldtype: 'Section Break', label: `Available Blocks at ${frm.doc.from_site}` },
        { fieldname: 'items_html', fieldtype: 'HTML' }
        ],
        primary_action_label: 'Add Selected',
        primary_action: function () {
            const values = d.get_values();
            const selected_items = [];

            const checkedBoxes = d.$wrapper.find('input[data-item-checkbox="1"]:checked');
            checkedBoxes.each(function () {
                selected_items.push({
                    item_no: $(this).data('item-id'),
                    baps_project: values.baps_project,
                    item_type: values.item_type
                });
            });

            if (selected_items.length === 0) {
                frappe.msgprint(__('Please select at least one item.'));
                return;
            }

            const existing_items = (frm.doc.transport_item || []).map(row => row.item_no);
            let added_count = 0;
            selected_items.forEach(item => {
                if (!existing_items.includes(item.item_no)) {
                    let child_row = frm.add_child('transport_item');
                    child_row.baps_project = item.baps_project;
                    child_row.item_type = item.item_type;
                    child_row.item_no = item.item_no;
                    added_count++;
                }
            });

            frm.refresh_field('transport_item');
            frappe.show_alert({ message: __(added_count + " item(s) added to the table."), indicator: 'green' });
            d.hide();
        }
    });

    update_items_list(d, frm);
    d.show();
}


// ====================================================================================
// 2. MAIN EVENT HANDLERS (Transportation DocType)
// ====================================================================================

frappe.ui.form.on("Transportation", {

    // --- Core Form Handlers ---

    onload: function (frm) {
        if (frm.is_new() && !frm.doc.sender_name) {
            frm.set_value("sender_name", frappe.session.user);
        }
    },

    refresh: function (frm) {
        // Initial setup for UI and permissions
        toggle_header_fields(frm);
        lock_transport_grid(frm);
        
        // CUSTOM LOGIC: Update child table Status options based on to_site flag
        set_child_status_options(frm);

        // --- Gate Pass Filters ---
        frm.set_query("gate_pass_bookno", function () {
            return {
                query: "baps.baps.doctype.transportation.transportation.get_available_gate_pass_books",
                filters: {
                    'assigned_to': frappe.session.user
                }
            };
        });
        apply_gate_pass_no_filter(frm);

        // --- 'transport_item' Child Table Site Filter ---
        frm.fields_dict['transport_item'].grid.get_field('site').get_query = function (doc, cdt, cdn) {
            let exclude_sites = [];
            if (frm.doc.from_site) {
                exclude_sites.push(frm.doc.from_site);
            }
            if (frm.doc.to_site) {
                exclude_sites.push(frm.doc.to_site);
            }

            return {
                filters: {
                    'name': ['not in', exclude_sites.length ? exclude_sites : ['']]
                }
            };
        };

        // --- 'additional_items' Child Table Item Number Filter (Block) ---
        frm.set_query('item_number', 'additional_items', function (doc, cdt, cdn) {
            let row = locals[cdt][cdn];
            let item_type = (row.item_type || "").trim();
            let from_site = (doc.from_site || "").trim();

            if (!from_site) {
                frappe.msgprint(__("Please set 'From Site' on the main form first."));
                return { filters: { name: ["=", "___no_result___"] } };
            }
            if (!item_type) {
                frappe.msgprint(__("Please select 'Item Type' in this row first."));
                return { filters: { name: ["=", "___no_result___"] } };
            }

            return {
                filters: {
                    site: from_site,
                    transportation_status: "Can Transit"
                }
            };
        });

        // --- 'TO SITE' DYNAMIC FILTER LOGIC (On Refresh) ---
        if (frm.doc.from_site) {
            // Re-fetch site_type to ensure filter persistence on refresh/reload
            frappe.db.get_value('Site', frm.doc.from_site, 'site_type', (r) => {
                let filters = {};
                filters['name'] = ['!=', frm.doc.from_site]; // Base filter: cannot be 'from_site'

                // Your site_type filter logic was commented out, maintaining state
                // if (r.site_type === 'trade_partner') {
                //     filters['site_type'] = ['!=', 'trade_partner'];
                // }

                frm.set_query('to_site', () => {
                    return { filters: filters };
                });
            });
        } else {
            // 'from_site' is empty. Remove all filters from 'to_site'.
            frm.set_query('to_site', () => {
                return { filters: {} };
            });
        }
    },

    validate: function (frm) {
        // Merged Date Validation
        if (frm.doc.date) {
            let today = frappe.datetime.get_today();
            let past5 = frappe.datetime.add_days(today, -5);
            let tomorrow = frappe.datetime.add_days(today, 1);

            if (frm.doc.date < past5) {
                frappe.throw(__("Date cannot be older than 5 days. Please select a valid date."));
            }

            if (frm.doc.date > tomorrow) {
                frappe.throw(__("You can select only up to tomorrow’s date."));
            }
        }
    },

    // --- Field-level Event Handlers ---

    from_site: function (frm) {
        // 1. Clear the 'To Site' field.
        frm.set_value('to_site', '');

        // 2. Clear 'Gate Pass No' and re-apply filter (dependency chain)
        frm.set_value("gate_pass_no", "");
        apply_gate_pass_no_filter(frm);

        // 3. Apply 'to_site' filter based on 'from_site'
        if (frm.doc.from_site) {
            // Fetch its 'site_type' from the server.
            frappe.db.get_value('Site', frm.doc.from_site, 'site_type', (r) => {
                let filters = {};
                filters['name'] = ['!=', frm.doc.from_site]; // Base filter: cannot be 'from_site'

                frm.set_query('to_site', () => {
                    return { filters: filters };
                });
            });
        } else {
            // 'from_site' is empty. Remove all filters from 'to_site'.
            frm.set_query('to_site', () => {
                return { filters: {} };
            });
        }
    },

    to_site: function (frm) {
        // Critical: Check for same-site conflict
        if (frm.doc.from_site && frm.doc.to_site && frm.doc.from_site === frm.doc.to_site) {
            frappe.msgprint(__("From Site and To Site cannot be the same."));
            frm.set_value("to_site", "");
            return;
        }

        // CUSTOM LOGIC: Fetch 'is_main_site_receiver' from Site on change
        // This relies on the 'fetch_from' property set in the DocType JSON.
        // We trigger the child option update here, relying on the value being fetched.
        // A slight delay ensures the fetch_from completes (though it usually is sync).
        setTimeout(() => {
            set_child_status_options(frm);
        }, 50);

    },

    date: function (frm) {
        // Merged Date Validation (on change)
        if (frm.doc.date) {
            let today = frappe.datetime.get_today();
            let past5 = frappe.datetime.add_days(today, -5);
            let tomorrow = frappe.datetime.add_days(today, 1);

            if (frm.doc.date < past5) {
                frappe.show_alert({ message: __("Date cannot be older than 5 days."), indicator: "red", });
                frm.set_value("date", "");
            }
            else if (frm.doc.date > tomorrow) {
                frappe.show_alert({ message: __("You can select only up to tomorrow’s date."), indicator: "red", });
                frm.set_value("date", "");
            }
        }
    },

    gate_pass_bookno: function (frm) {
        frm.set_value("gate_pass_no", "");
        apply_gate_pass_no_filter(frm);
    },

    show_items: function (frm) {
        if (!frm.doc.from_site || !frm.doc.baps_project || !frm.doc.item_type) {
            frappe.throw(__("Please select a From Site, Baps Project, and Item Type first."));
            return;
        }
        show_items_dialog(frm);
    },

    driver_mobile_no: function (frm) {
        let field_name = 'driver_mobile_no';
        let phone_number = frm.doc[field_name] || "";

        let national_number = phone_number.substring(3).trim();
        let digits = national_number.replace(/\D/g, "");

        if (digits.length > 0 && "012345".includes(digits[0])) {
            digits = digits.substring(1);
        }
        if (digits.length > 10) {
            digits = digits.substring(0, 10);
        }

        let corrected_number = "+91 " + digits;
        if (frm.doc[field_name] !== corrected_number) {
            frm.set_value(field_name, corrected_number);
        }
    },
});


// ====================================================================================
// 3. CHILD TABLE HANDLERS (Transportation Status R)
// ====================================================================================

frappe.ui.form.on("Transportation Status R", {
    status: function (frm, cdt, cdn) {
        let row = locals[cdt][cdn];

        // Conditional visibility and clearing for the 'site' field
        if (row.status === "Send to site") {
            // Keep existing site value if present, and show field
            frappe.model.set_value(cdt, cdn, "site", row.site || "");
            frappe.meta.get_docfield("Transportation Status R", "site", frm.doc.name).hidden = 0;
        } else {
            // Hide and clear Site field
            frappe.model.set_value(cdt, cdn, "site", "");
            frappe.meta.get_docfield("Transportation Status R", "site", frm.doc.name).hidden = 1;
        }

        frm.refresh_field("transport_item");
    },

    transport_item_add: function (frm) {
        toggle_header_fields(frm);
        lock_transport_grid(frm);
    },

    transport_item_remove: function (frm) {
        toggle_header_fields(frm);
        lock_transport_grid(frm);
    }
});


// ====================================================================================
// 4. CHILD TABLE HANDLERS (Additional Material Received)
// (Logic kept as is)
// ====================================================================================

frappe.ui.form.on('Additional Material Received', {
    accept: function (frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        if (!frm.doc.to_site) {
            frappe.msgprint(__('Please set "To Site" on Transportation before accepting.'));
            return;
        }

        if (!row.item_type || !row.item_number) {
            frappe.msgprint(__('Item Type and Item Number are required before accepting.'));
            return;
        }

        if (row.decision_status && row.decision_status !== 'Pending') {
            frappe.msgprint(__('This row is already {0}.').format(row.decision_status));
            return;
        }

        frappe.call({
            method: 'baps.baps.doctype.transportation.transportation.accept_additional_item',
            args: {
                transportation: frm.doc.name,
                row_name: row.name
            },
            freeze: true,
            freeze_message: __('Accepting item...'),
            callback: function (r) {
                if (r.message) {
                    frappe.model.set_value(cdt, cdn, 'decision_status', r.message.decision_status);
                }

                frappe.show_alert({
                    message: __('Item accepted and moved to {0}.').format(frm.doc.to_site),
                    indicator: 'green'
                });

                frm.reload_doc(); // ensures grid re-renders with buttons disabled/hidden
            }
        });
    },

    reject: function (frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        if (row.decision_status && row.decision_status !== 'Pending') {
            frappe.msgprint(__('This row is already {0}.').format(row.decision_status));
            return;
        }

        frappe.confirm(
            __('Are you sure you want to reject this additional item?'),
            function () {
                frappe.call({
                    method: 'baps.baps.doctype.transportation.transportation.reject_additional_item',
                    args: {
                        transportation: frm.doc.name,
                        row_name: row.name
                    },
                    freeze: true,
                    freeze_message: __('Rejecting item...'),
                    callback: function (r) {
                        if (r.message) {
                            frappe.model.set_value(cdt, cdn, 'decision_status', r.message.decision_status);
                        }

                        frappe.show_alert({
                            message: __('Item has been rejected.'),
                            indicator: 'orange'
                        });

                        frm.reload_doc();
                    }
                });
            }
        );
    },

    refresh: function (frm, cdt, cdn) {
        const row = locals[cdt][cdn];
        const grid = frm.fields_dict.additional_items?.grid;
        if (!grid) return;

        const grid_row = grid.get_row(row.name);
        if (!grid_row) return;

        const processed = row.decision_status && row.decision_status !== 'Pending';

        // If processed, disable buttons at row level
        grid_row.toggle_enable('accept', !processed);
        grid_row.toggle_enable('reject', !processed);
    }
});
//==================================================
    // LOGIC FOR 'Additional Material Received'
    //==================================================
    // 'additional_items' is the fieldname for the table in Transportation
    // 'item_number' is the fieldname in the child table "Additional Material Received"
    // additional_items_item_number: function (frm, cdt, cdn) {
    //     let row = locals[cdt][cdn];

    //     // Get all required values
    //     let item_number = (row.item_number || "").trim();
    //     let item_type = (row.item_type || "").trim();
    //     let from_site = frm.doc.from_site;

    //     // 1. Clear fields if item_number is erased
    //     if (!item_number) {
    //         frappe.model.set_value(cdt, cdn, 'baps_project', '');
    //         return;
    //     }

    //     // 2. Check for dependencies
    //     if (!from_site) {
    //         frappe.msgprint(__("Please set the 'From Site' on the main form first."));
    //         frappe.model.set_value(cdt, cdn, 'item_number', '');
    //         return;
    //     }

    //     if (!item_type) {
    //         frappe.msgprint(__("Please select an 'Item Type' in this row first."));
    //         frappe.model.set_value(cdt, cdn, 'item_number', '');
    //         return;
    //     }

    //     // 3. Fetch the item from the server to validate it and get details
    //     frappe.call({
    //         method: "frappe.client.get_list",
    //         args: {
    //             doctype: item_type, // <-- DYNAMIC, not hardcoded "Block"
    //             filters: {
    //                 'name': item_number,
    //                 'site': from_site,
    //                 'transportation_status': 'Can Transit'
    //             },
    //             fields: ["name", "baps_project"] // Fetch fields to auto-fill
    //         },
    //         callback: function (r) {
    //             if (r.message && r.message.length > 0) {
    //                 // --- Success ---
    //                 let item = r.message[0];

    //                 // Auto-fill baps_project if it's not already set
    //                 if (!row.baps_project) {
    //                     frappe.model.set_value(cdt, cdn, 'baps_project', item.baps_project);
    //                 }

    //                 frappe.show_alert({
    //                     message: __("Item {0} ({1}) validated at site {2}.").format(item_number, item_type, from_site),
    //                     indicator: 'green'
    //                 });

    //             } else {
    //                 // --- Failure ---
    //                 frappe.msgprint(
    //                     __("Error: Item {0} ({1}) Was not at site '{2}' .")
    //                         .format(item_number, item_type, from_site)
    //                 );
    //                 frappe.model.set_value(cdt, cdn, 'item_number', ''); // Clear invalid entry
    //                 frappe.model.set_value(cdt, cdn, 'baps_project', '');
    //             }
    //         },
    //         error: function (r) {
    //             // This will catch errors if 'item_type' is not a real DocType
    //             // or if it's missing 'site'/'transportation_status' fields.
    //             frappe.msgprint(__("Error validating Item Type '{0}'. Check if it is a valid DocType with 'site' and 'transportation_status' fields.").format(item_type));
    //             frappe.model.set_value(cdt, cdn, 'item_number', '');
    //         }
    //     });
    // }