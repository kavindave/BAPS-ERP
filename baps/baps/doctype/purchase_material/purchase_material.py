# PART 1 — IMPORTS + DOCUMENT CLASS + HIGH LEVEL NOTES
# =====================================================

import frappe
from frappe.model.document import Document
from frappe.model.naming import make_autoname
from frappe.utils import nowdate

class PurchaseMaterial(Document):
    def before_save(self):
        # Do not auto-create IDs here; created only via place_section_order
        # or generate_section_order_id
        pass
# PART 2 — SIZE LIST HELPERS (GET / CREATE / SYNC / CLEAR)
# =========================================================

def _get_size_list_for_project(baps_project):
    return frappe.db.get_value("Size List Creation",
        {"baps_project": baps_project}, "name")


def _create_size_list_for_project(baps_project, order_id):
    form_name = make_autoname("SLF-.####")

    size_list_form = frappe.new_doc("Size List Form")
    size_list_form.name = form_name
    if hasattr(size_list_form, "project"):
        size_list_form.project = baps_project
    size_list_form.insert(ignore_permissions=True)

    new_doc = frappe.new_doc("Size List Creation")
    new_doc.baps_project = baps_project
    new_doc.order_id = order_id
    new_doc.prep_date = nowdate()
    new_doc.form_number = form_name
    new_doc.insert(ignore_permissions=True)

    frappe.logger().info(f"Created Size List Creation {new_doc.name} for project {baps_project}")
    return new_doc.name


def _sync_order_id_to_size_list(baps_project, order_id, auto_create=False, tag=""):
    try:
        size_list = _get_size_list_for_project(baps_project)

        if size_list:
            frappe.db.set_value("Size List Creation", size_list, "order_id", order_id)
            frappe.logger().info(f"Updated Size List Creation {size_list} with order_id {order_id} [{tag}]")

        elif auto_create:
            size_list = _create_size_list_for_project(baps_project, order_id)

        else:
            frappe.throw(f"Size List Creation not found for project {baps_project}.")

        frappe.db.commit()
        return size_list

    except Exception as e:
        frappe.log_error(f"_sync_order_id_to_size_list error: {e}", "Size List Sync")
        raise


def _clear_order_id_from_size_list(order_id):
    try:
        frappe.db.sql("""
            UPDATE `tabSize List Creation`
            SET order_id = NULL
            WHERE order_id = %s
        """, (order_id,))
        frappe.db.commit()
        frappe.logger().info(f"Cleared order_id {order_id} from Size List Creation")
    except Exception as e:
        frappe.log_error(f"_clear_order_id_from_size_list error: {e}", "Size List Clear")
        raise
# PART 3 — BASE STONE QUERY + VOLUME CALC
# ========================================

def _base_stone_query(baps_project, main_part=None, sub_part=None, limit=500, offset=0):
    if not baps_project:
        return []

    where = ["parent.docstatus IN (0,1)", "parent.baps_project = %s"]
    params = [baps_project]

    if main_part:
        where.append("LOWER(parent.main_part) LIKE %s")
        params.append(f"%{main_part.lower()}%")

    if sub_part:
        where.append("LOWER(parent.sub_part) LIKE %s")
        params.append(f"%{sub_part.lower()}%")

    sql = f"""
        SELECT item.name AS stone_detail_id, item.stone_code, item.stone_name,
               item.l1, item.l2, item.b1, item.b2, item.h1, item.h2,
               COALESCE(item.volume, item.size_list_volume) AS size_list_volume,
               item.cutting_planning_id, item.carving_id, item.polishing_id, item.order_id,
               parent.carving, parent.polishing, parent.main_part, parent.sub_part
        FROM `tabSize List Creation Item` item
        JOIN `tabSize List Creation` parent ON item.parent = parent.name
        WHERE {" AND ".join(where)}
        ORDER BY item.stone_code ASC
        LIMIT %s OFFSET %s
    """

    params.extend([limit, offset])
    return frappe.db.sql(sql, tuple(params), as_dict=True)


def _compute_volume(stones):
    for s in stones:
        vol = s.get("size_list_volume")

        if not vol:
            try:
                l = ((s.get("l1") or 0) + (s.get("l2") or 0)) / 2
                b = ((s.get("b1") or 0) + (s.get("b2") or 0)) / 2
                h = ((s.get("h1") or 0) + (s.get("h2") or 0)) / 2
                vol = round((l * b * h) / 1728, 3)
            except:
                vol = None

        s["volume"] = vol

    return stones
# PART 4 — STONE FETCH APIS
# ==========================

@frappe.whitelist()
def get_published_stones(baps_project=None, main_part=None, sub_part=None, limit=500, offset=0):
    try:
        limit = int(limit or 500)
        offset = int(offset or 0)

        stones = _base_stone_query(
            baps_project, main_part=main_part, sub_part=sub_part,
            limit=limit, offset=offset
        )

        stones = [
            s for s in stones
            if not s.get("carving_id")
            and not s.get("polishing_id")
            and not s.get("cutting_planning_id")
            and not s.get("order_id")
        ]

        return _compute_volume(stones)

    except Exception as e:
        frappe.log_error(f"get_published_stones error: {e}", "Purchase Material API")
        return []


@frappe.whitelist()
def get_carving_stones(baps_project=None, main_part=None, sub_part=None, limit=500, offset=0):
    try:
        stones = _base_stone_query(baps_project, main_part, sub_part, limit, offset)
        stones = [s for s in stones if s.get("carving") == 1]
        return _compute_volume(stones)
    except Exception as e:
        frappe.log_error(f"get_carving_stones error: {e}", "Purchase Material API")
        return []


@frappe.whitelist()
def get_polishing_stones(baps_project=None, main_part=None, sub_part=None, limit=500, offset=0):
    try:
        stones = _base_stone_query(baps_project, main_part, sub_part, limit, offset)
        stones = [s for s in stones if s.get("polishing") == 1]
        return _compute_volume(stones)
    except Exception as e:
        frappe.log_error(f"get_polishing_stones error: {e}", "Purchase Material API")
        return []
    
# ============================================================
# FETCH CARVING-REQUIRED STONES (Direct Carved Section)
# ============================================================
@frappe.whitelist()
def get_carving_required_stones(baps_project):
    if not baps_project:
        return []

    stones = frappe.db.sql("""
        SELECT
            item.stone_code,
            item.stone_name,
            item.l1, item.l2,
            item.b1, item.b2,
            item.h1, item.h2,
            item.volume AS size_list_volume,
            parent.main_part,
            parent.sub_part
        FROM `tabSize List Creation Item` item
        JOIN `tabSize List Creation` parent
            ON item.parent = parent.name
        WHERE parent.baps_project = %s
          AND parent.docstatus IN (0, 1)
          AND IFNULL(parent.carving, 0) = 1
          AND IFNULL(item.stone_code, '') != ''
        ORDER BY item.stone_code ASC
    """, (baps_project,), as_dict=True)

    return _compute_volume(stones)



# ============================================================
# FETCH POLISHING-REQUIRED STONES (Direct Polish Section)
# ============================================================
@frappe.whitelist()
def get_polishing_required_stones(baps_project):
    if not baps_project:
        return []

    stones = frappe.db.sql("""
        SELECT
            item.stone_code,
            item.stone_name,
            item.l1, item.l2,
            item.b1, item.b2,
            item.h1, item.h2,
            item.volume AS size_list_volume,
            parent.main_part,
            parent.sub_part
        FROM `tabSize List Creation Item` item
        JOIN `tabSize List Creation` parent
            ON item.parent = parent.name
        WHERE parent.baps_project = %s
          AND parent.docstatus IN (0, 1)
          AND IFNULL(parent.polishing, 0) = 1
          AND IFNULL(item.stone_code, '') != ''
        ORDER BY item.stone_code ASC
    """, (baps_project,), as_dict=True)

    return _compute_volume(stones)

# PART 5 — SECTION MAPPING + PROJECT FIELD MAP
# ============================================

_SECTION_MAP = {
    "cut": {
        "child_table_field": "direct_cut_stone_details",
        "size_list_field": "order_id",
        "pm_order_field": "order_id",
        "id_prefix": "ORDNO-.####"
    },
    "carve": {
        "child_table_field": "direct_carved_stone_details",
        "size_list_field": "carving_id",
        "pm_order_field": "carving_id",
        "id_prefix": "CORDNO-.####"
    },
    "polish": {
        "child_table_field": "direct_polish_stone_details",
        "size_list_field": "polishing_id",
        "pm_order_field": "polishing_id",
        "id_prefix": "PORDNO-.####"
    }
}

_PROJECT_FIELD_BY_SECTION = {
    "cut": "baps_project",
    "carve": "baps_projectt",
    "polish": "baps_projecttt"
}


def _ensure_purchase_material_exists(name):
    if not frappe.db.exists("Purchase Material", name):
        frappe.throw("Purchase Material not found.")
# PART 6 — PLACE ORDER + CLEAR ORDER (CUT / CARVE / POLISH)
# ==========================================================

@frappe.whitelist()
def place_section_order(purchase_material_name, section):
    try:
        _ensure_purchase_material_exists(purchase_material_name)
        if section not in _SECTION_MAP:
            frappe.throw("Invalid section.")

        pm = frappe.get_doc("Purchase Material", purchase_material_name)
        cfg = _SECTION_MAP[section]

        child_field     = cfg["child_table_field"]
        size_list_field = cfg["size_list_field"]
        pm_order_field  = cfg["pm_order_field"]

        project = pm.get(_PROJECT_FIELD_BY_SECTION[section])
        if not project:
            frappe.throw("Please set Project on Purchase Material for this section.")

        selected = [r.get("stone_code") for r in pm.get(child_field) if r.get("stone_code")]
        if not selected:
            frappe.throw("No stones selected.")

        current_id = pm.get(pm_order_field)
        if not current_id:
            new_id = make_autoname(cfg["id_prefix"])
            pm.db_set(pm_order_field, new_id)
            id_to_use = new_id
        else:
            id_to_use = current_id

        size_list_name = _get_size_list_for_project(project)
        if not size_list_name:
            frappe.throw("Size List Creation not found for this project.")

        size_list = frappe.get_doc("Size List Creation", size_list_name)

        for item in size_list.size_list:
            if item.stone_code in selected:

                if section == "cut":
                    if item.carving_id or item.polishing_id or item.cutting_planning_id or item.order_id:
                        frappe.throw(f"Stone {item.stone_code} already used.")
                    item.db_set(size_list_field, id_to_use)

                elif section == "carve":
                    if item.polishing_id or item.cutting_planning_id or item.order_id:
                        frappe.throw(f"Stone {item.stone_code} cannot be carved.")
                    item.db_set(size_list_field, id_to_use)

                elif section == "polish":
                    if item.carving_id or item.cutting_planning_id or item.order_id:
                        frappe.throw(f"Stone {item.stone_code} cannot be polished.")
                    item.db_set(size_list_field, id_to_use)

        size_list.save(ignore_permissions=True)
        frappe.db.commit()
        return id_to_use

    except Exception as e:
        frappe.throw(f"Error placing section order: {e}")


@frappe.whitelist()
def clear_section_order(purchase_material_name, section):
    try:
        _ensure_purchase_material_exists(purchase_material_name)

        if section not in _SECTION_MAP:
            frappe.throw("Invalid section.")

        pm = frappe.get_doc("Purchase Material", purchase_material_name)
        cfg = _SECTION_MAP[section]

        child_field     = cfg["child_table_field"]
        size_list_field = cfg["size_list_field"]
        pm_order_field  = cfg["pm_order_field"]

        order_id = pm.get(pm_order_field)
        if not order_id:
            frappe.throw("No order ID found.")

        project = pm.get(_PROJECT_FIELD_BY_SECTION[section])
        if not project:
            frappe.throw("Project not found.")

        size_list_name = _get_size_list_for_project(project)
        if not size_list_name:
            frappe.throw("Size List Creation not found.")

        size_list = frappe.get_doc("Size List Creation", size_list_name)

        selected = [r.get("stone_code") for r in pm.get(child_field) if r.get("stone_code")]

        if not selected:
            for item in size_list.size_list:
                if item.get(size_list_field) == order_id:
                    item.db_set(size_list_field, None)
        else:
            for item in size_list.size_list:
                if item.stone_code in selected and item.get(size_list_field) == order_id:
                    item.db_set(size_list_field, None)

        size_list.save(ignore_permissions=True)
        pm.db_set(pm_order_field, None)

        frappe.db.commit()
        return "OK"

    except Exception as e:
        frappe.throw(f"Error clearing section order: {e}")
# PART 7 — LOT ORDER + GENERATE ORDER ID (CUT/CARVE/POLISH)
# ==========================================================

@frappe.whitelist()
def place_lot_order_and_sync(purchase_material_name):
    if not frappe.db.exists("Purchase Material", purchase_material_name):
        frappe.throw("Purchase Material not found.")

    doc = frappe.get_doc("Purchase Material", purchase_material_name)

    if not doc.baps_projecttttt:
        frappe.throw("Project is required for Lot Order.")

    if not doc.lot_order_id:
        lot_id = make_autoname("LORDNO-.####")
        doc.db_set("lot_order_id", lot_id)
    else:
        lot_id = doc.lot_order_id

    _sync_order_id_to_size_list(doc.baps_projecttttt, lot_id, auto_create=True, tag="LORD-PM")

    frappe.msgprint(f"Lot Order Created: {lot_id}")
    return lot_id


@frappe.whitelist()
def cancel_lot_order(purchase_material_name):
    if not frappe.db.exists("Purchase Material", purchase_material_name):
        frappe.throw("Purchase Material not found.")

    doc = frappe.get_doc("Purchase Material", purchase_material_name)
    if not doc.lot_order_id:
        frappe.throw("No Lot Order ID found.")

    lot_id = doc.lot_order_id

    _clear_order_id_from_size_list(lot_id)
    doc.db_set("lot_order_id", None)

    frappe.msgprint(f"Lot Order Cancelled: {lot_id}")
    return "OK"


@frappe.whitelist()
def generate_section_order_id(purchase_material_name, section):
    try:
        if not frappe.db.exists("Purchase Material", purchase_material_name):
            frappe.throw("Purchase Material not found.")

        if section not in ("cut", "carve", "polish"):
            frappe.throw("Invalid section.")

        pm = frappe.get_doc("Purchase Material", purchase_material_name)

        section_map = {
            "cut":   {"pm_field": "order_id",      "prefix": "ORDNO-.####"},
            "carve": {"pm_field": "carving_id",    "prefix": "CORDNO-.####"},
            "polish":{"pm_field": "polishing_id",  "prefix": "PORDNO-.####"}
        }

        cfg = section_map[section]
        current = pm.get(cfg["pm_field"])

        if current:
            return current

        new_id = make_autoname(cfg["prefix"])
        pm.db_set(cfg["pm_field"], new_id)

        frappe.db.commit()
        frappe.msgprint(f"Generated {new_id}")

        return new_id

    except Exception as e:
        frappe.throw(f"Error generating order id: {e}")

# ============================================================
# MAIN PART LIST FOR A PROJECT
# ============================================================
@frappe.whitelist()
def get_main_parts(baps_project=None):
    if not baps_project:
        return []

    rows = frappe.db.sql("""
        SELECT DISTINCT main_part
        FROM `tabSize List Creation`
        WHERE baps_project = %s
          AND IFNULL(main_part, '') != ''
    """, (baps_project,), as_dict=True)

    return [r.main_part for r in rows]


# ============================================================
# SUB PART LIST (FILTERED BY PROJECT + OPTIONAL MAIN PART)
# ============================================================
@frappe.whitelist()
def get_sub_parts(baps_project=None, main_part=None):
    if not baps_project:
        return []

    where = ["baps_project = %s"]
    params = [baps_project]

    if main_part:
        where.append("main_part = %s")
        params.append(main_part)

    sql = f"""
        SELECT DISTINCT sub_part
        FROM `tabSize List Creation`
        WHERE {" AND ".join(where)}
          AND IFNULL(sub_part, '') != ''
    """

    rows = frappe.db.sql(sql, tuple(params), as_dict=True)
    return [r.sub_part for r in rows]


# ============================================================
# FETCH ALL AVAILABLE STONES FOR DIRECT CUT (FINAL WORKING)
# ============================================================
@frappe.whitelist()
def get_filtered_size_list_items(baps_project, main_part="", sub_part="", stone_name=""):
    """
    Fetch stones for Direct Cut:
    - always load full stone list for selected project
    - apply main/sub/stone filters only when provided
    """

    if not baps_project:
        return []

    rows = frappe.db.sql("""
        SELECT
            item.stone_code,
            item.stone_name,
            item.l1, item.l2,
            item.b1, item.b2,
            item.h1, item.h2,
            item.volume AS size_list_volume,
            parent.main_part,
            parent.sub_part
        FROM `tabSize List Creation Item` item
        JOIN `tabSize List Creation` parent
            ON item.parent = parent.name
        WHERE parent.baps_project = %s
          AND parent.docstatus IN (0, 1)
          AND IFNULL(item.stone_code, '') != ''
    """, (baps_project,), as_dict=True)

    stones = rows

    # -------------------------------
    # APPLY FILTERS ONLY WHEN SELECTED
    # -------------------------------
    if main_part:
        stones = [s for s in stones if s.main_part == main_part]

    if sub_part:
        stones = [s for s in stones if s.sub_part == sub_part]

    if stone_name:
        stones = [
            s for s in stones
            if stone_name.lower() in (s.stone_name or "").lower()
        ]

    # -------------------------------
    # CALCULATE VOLUME IF NOT STORED
    # -------------------------------
    for s in stones:
        if not s.get("size_list_volume"):
            l = ((s.l1 or 0) + (s.l2 or 0)) / 2
            b = ((s.b1 or 0) + (s.b2 or 0)) / 2
            h = ((s.h1 or 0) + (s.h2 or 0)) / 2
            s["volume"] = round((l * b * h) / 1728, 3)
        else:
            s["volume"] = s["size_list_volume"]

    return stones
