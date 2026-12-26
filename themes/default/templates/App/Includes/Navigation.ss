<% if $Menu(1) %>
	<button class="menu-button" id="menuButton" type="button" aria-controls="menu1" aria-label="<%t Page.MENU 'Menu' %>" aria-expanded="false">
		<span class="txt" ><%t Page.MENU "Menu" %></span>
		<span class="burger-icon" aria-hidden="true"></span>
	</button>
	<nav class="nav" aria-label="<%t Page.NavAriaLabel 'Menu' %>">
		<menu id="menu1" class="menu1">
			<% loop $Menu(1) %>
				<li data-linkingmode="$ID" class="<% if not $HideSubNavi && $Childrenexcluded %> has-children<% end_if %>">
					<a href="$Link"<% if $NewWindow %> target="_blank" rel="noopener"<% end_if %>>$MenuTitle.NormalizedXML</a>
					<% if not $HideSubNavi && $Childrenexcluded %><button type="button" class="trigger" aria-expanded="false" aria-controls="submenu-$ID" aria-label="<%t Page.SUBMENU_TOGGLE 'Submenu of {title}' title=$MenuTitle %>"><span></span></button>
						<menu id="submenu-$ID" class="menu2">
							<% loop $Childrenexcluded %>
								<li data-linkingmode="$ID">
									<a href="$Link"<% if $NewWindow %> target="_blank" rel="noopener"<% end_if %>>$MenuTitle.NormalizedXML</a>
								</li>
							<% end_loop %>
						</menu>
					<% end_if %>
				</li>
			<% end_loop %>
		</menu>
	</nav>
<% end_if %>
